import test from 'node:test';
import assert from 'node:assert/strict';
import { pulses, withTestAudio } from '../src/lib/soundCheck';
import { AudioClock } from './audioClock';

test('quiet checks pan left, right and centre only on request and release on cancel', async () => {
  const clock = new AudioClock();
  const pans: Array<{ value: number }> = [];
  const create = clock.createStereoPanner.bind(clock);
  clock.createStereoPanner = () => {
    const node = create();
    pans.push(node.pan);
    return node;
  };
  const controller = new AbortController();
  await pulses(clock.asContext(), controller.signal, 0);
  assert.equal(clock.starts.length, 0);
  const run = withTestAudio(
    controller.signal,
    (ctx) => pulses(ctx, controller.signal, 1),
    clock.asContext(),
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(
    pans.map((p) => p.value),
    [-1, 1, 0],
  );
  assert.equal(clock.starts.length, 3);
  controller.abort();
  await assert.rejects(run);
  assert.equal(clock.disconnected, 3);
  assert.equal(clock.closed, 1);
});

test('aborting a pending unlock cannot trigger a late sound', async () => {
  const clock = new AudioClock();
  const controller = new AbortController();
  let unlock!: () => void;
  clock.resume = () =>
    new Promise<void>((resolve) => {
      unlock = resolve;
    });
  const run = withTestAudio(
    controller.signal,
    (ctx) => pulses(ctx, controller.signal, 1),
    clock.asContext(),
  );
  controller.abort();
  unlock();
  await assert.rejects(run);
  assert.equal(clock.starts.length, 0);
  assert.equal(clock.closed, 1);
});

test('a stalled inspection times out, closes its context and cannot report late success', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const clock = new AudioClock();
  const controller = new AbortController();
  let finish!: () => void;
  const run = withTestAudio(
    controller.signal,
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    clock.asContext(),
  );
  await new Promise((resolve) => setImmediate(resolve));
  t.mock.timers.tick(30001);
  await assert.rejects(run, /Audio check stopped/);
  finish();
  assert.equal(clock.closed, 1);
  assert.equal(clock.starts.length, 0);
});

test('an interruption stops the three pulses and cleans up the test context', async () => {
  const clock = new AudioClock();
  const { signal } = new AbortController();
  const run = withTestAudio(signal, (ctx) => pulses(ctx, signal, 1), clock.asContext());
  await new Promise((resolve) => setImmediate(resolve));
  clock.change('suspended');
  await assert.rejects(run);
  assert.equal(clock.disconnected, 3);
  assert.equal(clock.closed, 1);
});

test('a single-side check schedules only the requested pulse and honours mute', async () => {
  for (const side of ['left', 'right'] as const) {
    const clock = new AudioClock();
    const controller = new AbortController();
    const panner = clock.createStereoPanner();
    clock.createStereoPanner = () => panner;
    await pulses(clock.asContext(), controller.signal, 0, side);
    assert.equal(clock.starts.length, 0);
    const run = pulses(clock.asContext(), controller.signal, 1.5, side);
    assert.equal(panner.pan.value, side === 'left' ? -1 : 1);
    assert.equal(clock.starts.length, 1);
    controller.abort();
    await run;
    assert.equal(clock.disconnected, 1);
  }
});
