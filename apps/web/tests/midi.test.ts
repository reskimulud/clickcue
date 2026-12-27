import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPress, mappedAction, parseMappings } from '../src/lib/midi';

test('held notes ignore repeat velocity and release with Note Off or zero velocity', () => {
  const held = new Set<string>();
  const note = (status: number, value: number) =>
    detectPress(held, Uint8Array.of(status, 60, value));
  const expected = { kind: 'note', channel: 16, number: 60 };
  assert.deepEqual(note(0x9f, 1), expected);
  assert.equal(note(0x9f, 127), undefined);
  assert.equal(note(0x8f, 64), undefined);
  assert.deepEqual(note(0x9f, 99), expected);
  assert.equal(note(0x9f, 0), undefined);
  assert.deepEqual(note(0x9f, 1), expected);
});

test('CC switches trigger only on a rising edge and are independent of notes and channels', () => {
  const held = new Set<string>();
  const press = (...bytes: number[]) => detectPress(held, Uint8Array.from(bytes));
  assert.equal(press(0xb0, 0, 63), undefined);
  assert.deepEqual(press(0xb0, 0, 64), { kind: 'cc', channel: 1, number: 0 });
  assert.equal(press(0xb0, 0, 127), undefined);
  assert.equal(press(0xb1, 0, 127)?.channel, 2);
  assert.equal(press(0x90, 0, 1)?.kind, 'note');
  assert.equal(press(0xb0, 0, 0), undefined);
  assert.equal(press(0xb0, 0, 127)?.kind, 'cc');
  assert.equal(press(0xb1, 0, 127), undefined);
});

test('unsupported, incomplete and invalid MIDI messages are inert', () => {
  const held = new Set<string>();
  for (const data of [
    null,
    [],
    [0xf8],
    [0x90, 60],
    [0x90, 128, 90],
    [0x90, 1, 255],
    [0xe0, 0, 64],
    [0xf0, 1, 0xf7],
    [0x90, 1, 1, 1],
  ]) {
    assert.equal(detectPress(held, data && Uint8Array.from(data)), undefined);
  }
  assert.equal(held.size, 0);
});

test('stored bindings must be valid and unambiguous', () => {
  const play = { kind: 'note', channel: 1, number: 127 } as const;
  const stop = { ...play, kind: 'cc' } as const;
  for (const raw of [null, '{', 'null', '5', '[]', JSON.stringify({ play, stop: play })])
    assert.deepEqual(parseMappings(raw), {});
  for (const invalid of [
    null,
    8,
    { kind: 'clock' },
    { channel: '1' },
    { channel: 17 },
    { number: -1 },
    { number: 128 },
    { number: 2.5 },
  ]) {
    const entry = typeof invalid === 'object' && invalid ? { ...play, ...invalid } : invalid;
    assert.deepEqual(parseMappings(JSON.stringify({ play: entry, stop })), {});
  }
  const stored = parseMappings(JSON.stringify({ play, stop, other: play }));
  assert.deepEqual(stored, { play, stop });
  assert.equal(mappedAction(stored, play), 'play');
  assert.equal(mappedAction(stored, stop), 'stop');
  assert.equal(mappedAction(stored, { ...play, channel: 2 }), undefined);
});
