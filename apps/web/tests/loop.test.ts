import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultCue } from '../src/lib/types';
import { setup, reference, AudioClock } from './audioClock';

test('100 passes across tempo and meter changes schedule A once and exclude B', async (t) => {
  const { engine, clock, options, advance, ticks, frames } = setup(t);
  const part = options.song.sections[0]!;
  part.bars = 1;
  options.song.sections.push({ ...part, id: 'b', beatUnit: 8, beatsPerBar: 6, bpm: 97 });
  const beat = 30 / 97;
  const a = 1.5,
    b = 2 + 2 * beat,
    period = b - a;
  options.startTime = a;
  options.loop = { start: a, end: b };
  const cue = { ...defaultCue(part.id), beat: 4, audioKey: 'tone' };
  options.song.cues = [
    cue,
    { ...cue, sectionId: 'b', beat: 1, tick: 480 },
    { ...cue, sectionId: 'b', beat: 3, audioKey: 'bad' },
  ];
  options.cueAudio.bad = { base64: '', mimeType: 'audio/wav' };
  reference(options, -0.5, 'early');
  reference(options, 1.75, 'late');
  reference(options, b, 'outside');
  let ended = 0;
  options.onEnded = () => ended++;
  await engine.start(options, clock.asContext());
  const errors: number[] = [];
  for (let i = 0; i < 100; i++) {
    const start = 0.12 + i * period;
    for (let now = start; now < start + period - 0.16; now += 0.025) advance(now);
    const events = clock.starts.filter(
      (e) => e.time >= start - 1e-7 && e.time < start + period - 1e-7,
    );
    const expected = {
      click: [0, 0.5, 0.5 + beat],
      cue: [0, 0.5 + beat / 2],
      reference: [0, 0.25],
    };
    for (const [type, times] of Object.entries(expected)) {
      const actual = events.filter((e) => e.type === type);
      assert.equal(actual.length, times.length);
      actual.forEach((entry, k) => errors.push(Math.abs(entry.time - start - times[k]!)));
      if (type === 'reference')
        assert.deepEqual(
          actual.map((e) => e.offset),
          [2, 0],
        );
      if (type !== 'click')
        assert.ok(actual.every((e) => Math.abs(e.end! - start - period) < 1e-7));
    }
    advance(start + period - 0.14);
  }
  const worst = Math.max(...errors) * 1000;
  t.diagnostic('100 cycles worst=' + worst + ' ms');
  assert.ok(worst <= 1);
  assert.equal(clock.decodeCount, 3);
  assert.equal(ended, 0);
  engine.stop();
  assert.equal(ticks.size + frames.size, 0);
  assert.equal(clock.starts.length, clock.disconnected);
});
test('short loops fill the horizon, recover after a gap and never leak into Live Mode', async (t) => {
  const { engine, clock, options, advance } = setup(t);
  Object.assign(options.song.sections[0]!, { beatUnit: 8, bpm: 300 });
  options.startTime = 0;
  options.loop = { start: 0, end: 0.1 };
  reference(options, -1);
  await engine.start(options, clock.asContext());
  advance(0.125);
  assert.equal(clock.starts.length, 6);
  advance(10.14);
  const next = clock.starts.filter((s) => s.type === 'reference').at(-1)!;
  assert.ok(Math.abs(next.time - 10.22) < 1e-6);
  assert.ok(clock.starts.length <= 12);
  const live = new AudioClock();
  delete options.startTime;
  await engine.start(options, live.asContext());
  assert.equal(clock.disconnected, clock.starts.length);
  advance(2);
  assert.equal(live.starts.filter((x) => x.type === 'reference').length, 1);
});
test('a click-only loop skips decoding, count-in and attacks outside the range', async (t) => {
  const { engine, clock, options, advance } = setup(t);
  options.startTime = 0;
  options.loop = { start: 0.25, end: 0.75 };
  options.clickOnly = true;
  options.countIn = true;
  reference(options, 0);
  await engine.start(options, clock.asContext());
  for (let i = 0; i <= 100; i++) advance(i / 100);
  assert.equal(clock.decodeCount, 0);
  assert.deepEqual(
    clock.starts.map((s) => [s.type, Math.round(s.time * 1000)]),
    [
      ['click', 370],
      ['click', 870],
    ],
  );
  engine.stop();
});
