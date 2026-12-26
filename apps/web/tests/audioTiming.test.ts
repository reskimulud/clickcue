import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultCue } from '../src/lib/types';
import { setup, reference } from './audioClock';

for (const mode of ['full', 'jump', 'seek'] as const) {
  test('controlled clock: ' + mode, async (t) => {
    const { engine, clock, advance, options } = setup(t);
    const { song } = options;
    song.sections = [];
    song.cues = [];
    // Independent score in seconds per beat. No timeline/scheduler helpers.
    const parts = [
      { bpm: 120, beatsPerBar: 4, beatUnit: 4, seconds: 0.5 },
      { bpm: 97, beatsPerBar: 4, beatUnit: 4, seconds: 60 / 97 },
      { bpm: 97, beatsPerBar: 3, beatUnit: 4, seconds: 60 / 97 },
      { bpm: 133, beatsPerBar: 6, beatUnit: 8, seconds: 30 / 133 },
    ];
    const start = mode === 'full' ? 0 : mode === 'jump' ? 64 : 64.4;
    options.countIn = mode !== 'seek';
    options.startSectionIndex = mode === 'jump' ? 1 : 0;
    if (mode === 'seek') options.startTime = start;
    const beat = parts[options.startSectionIndex]!.seconds;
    const count = options.countIn ? 4 : 0;
    const first = 0.12 + count * beat;
    const clicks = Array.from({ length: count }, (_, i) => 0.12 + i * beat);
    const cues: number[] = [];
    let duration = 0;
    for (let i = 0; i < 40; i++) {
      const { seconds, ...part } = parts[i % 4]!;
      const id = String(i);
      const subdivision = i % 2 === 0 ? 2 : 1;
      song.sections.push({ ...part, id, name: id, bars: 32, subdivision });
      song.cues.push({ ...defaultCue(id), audioKey: 'tone' });
      if (duration >= start) cues.push(first + (duration - start));
      for (let n = 0; n < 32 * part.beatsPerBar * subdivision; n++) {
        const time = duration + (n * seconds) / subdivision;
        if (time >= start) clicks.push(first + (time - start));
      }
      duration += 32 * part.beatsPerBar * seconds;
    }
    reference(options, 75, 'later');
    reference(options, -2, 'early');
    reference(options, -130, 'finished');
    let ended = 0;
    options.onEnded = () => ended++;
    await engine.start(options, clock.asContext());
    for (let tick = 1; tick <= Math.ceil((duration + first - start) * 40) + 1; tick++)
      advance(tick / 40);
    assert.equal(ended, 1);
    function compare(type: string, expected: number[], offsets?: number[]) {
      const actual = clock.starts.filter((s) => s.type === type);
      assert.equal(actual.length, expected.length);
      const errors = expected.map((time, i) => Math.abs(time - actual[i]!.time) * 1000);
      const worst = Math.max(...errors);
      t.diagnostic(`${type} count=${actual.length} worst=${worst} ms`);
      assert.ok(worst <= 1);
      if (offsets)
        assert.deepEqual(
          actual.map((s) => s.offset),
          offsets,
        );
    }
    compare('click', clicks);
    compare('cue', cues);
    compare('reference', [first + 75 - start, first], [0, start + 2]);
  });
}

test('a delayed tick exposes the safety floor without shifting later beats', async (t) => {
  const { engine, clock, options, advance } = setup(t);
  await engine.start(options, clock.asContext());
  advance(0.7);
  advance(1);
  const clicks = clock.starts.filter((s) => s.type === 'click');
  const lateMs = (clicks[1]!.time - 0.62) * 1000;
  t.diagnostic('late tick error (ms): ' + lateMs);
  assert.ok(Math.abs(lateMs - 85) < 0.001);
  assert.ok(Math.abs(clicks[2]!.time - 1.12) < 0.001);
});
