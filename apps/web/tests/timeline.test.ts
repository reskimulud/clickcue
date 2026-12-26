import assert from 'node:assert/strict';
import test from 'node:test';
import {
  beatDuration,
  buildTimeline,
  cueBlockWidth,
  cuePositionAt,
  formatTime,
  positionAt,
  referenceSchedule,
  snapToBeat,
} from '../src/lib/timeline';
import type { Song } from '../src/lib/types';

function sampleSong(): Song {
  return {
    title: 'Tes',
    references: [],
    clickGain: 1,
    cueGain: 1,
    sections: [
      { id: 'a', name: 'A', bpm: 120, beatsPerBar: 4, beatUnit: 4, bars: 2, subdivision: 2 },
      { id: 'b', name: 'B', bpm: 60, beatsPerBar: 3, beatUnit: 4, bars: 1, subdivision: 1 },
    ],
    cues: [
      {
        id: 'c2',
        sectionId: 'b',
        bar: 1,
        beat: 2,
        text: 'B',
        languageCode: 'id-ID',
        voice: '',
        speakingRate: 1,
        gain: 1,
        pan: 0,
      },
      {
        id: 'c1',
        sectionId: 'a',
        bar: 2,
        beat: 3,
        text: 'A',
        languageCode: 'id-ID',
        voice: '',
        speakingRate: 1,
        gain: 1,
        pan: 0,
      },
      {
        id: 'c3',
        sectionId: 'b',
        bar: 99,
        beat: 99,
        text: 'clamp',
        languageCode: 'id-ID',
        voice: '',
        speakingRate: 1,
        gain: 1,
        pan: 0,
      },
      {
        id: 'c4',
        sectionId: 'hilang',
        bar: 1,
        beat: 1,
        text: 'skip',
        languageCode: 'id-ID',
        voice: '',
        speakingRate: 1,
        gain: 1,
        pan: 0,
      },
    ],
  };
}

test('beatDuration follows beatUnit', () => {
  assert.equal(beatDuration({ bpm: 120, beatUnit: 4 }), 0.5);
  assert.equal(beatDuration({ bpm: 120, beatUnit: 8 }), 0.25);
});

test('timeline computes duration, click, and cue positions', () => {
  const timeline = buildTimeline(sampleSong());
  assert.equal(timeline.spans.length, 2);
  assert.equal(timeline.spans[0]!.duration, 4);
  assert.equal(timeline.spans[1]!.start, 4);
  assert.equal(timeline.duration, 7);

  // 8 ketukan + 8 subdivisi di A, 3 ketukan di B
  assert.equal(timeline.clicks.length, 19);
  assert.deepEqual(timeline.clicks[0], { time: 0, kind: 'accent' });
  assert.deepEqual(timeline.clicks[1], { time: 0.25, kind: 'sub' });
  assert.ok(timeline.clicks.some((c) => c.time === 4 && c.kind === 'accent'));

  const cues = timeline.cues.map((entry) => [entry.cue.id, entry.time]);
  assert.deepEqual(cues, [
    ['c1', 3],
    ['c2', 5],
    ['c3', 6],
  ]);
});

test('positionAt maps time to section, bar, and beat', () => {
  const timeline = buildTimeline(sampleSong());
  assert.deepEqual(positionAt(timeline, 0), { sectionIndex: 0, bar: 1, beat: 1 });
  assert.deepEqual(positionAt(timeline, 2.5), { sectionIndex: 0, bar: 2, beat: 2 });
  assert.deepEqual(positionAt(timeline, 4.5), { sectionIndex: 1, bar: 1, beat: 1 });
  assert.deepEqual(positionAt(timeline, 5), { sectionIndex: 1, bar: 1, beat: 2 });
  assert.deepEqual(positionAt(timeline, 999), { sectionIndex: 1, bar: 1, beat: 3 });
  assert.deepEqual(positionAt({ spans: [], clicks: [], cues: [], duration: 0 }, 0), {
    sectionIndex: -1,
    bar: 1,
    beat: 1,
  });
  assert.equal(formatTime(125.4), '2:05');
});

test('snapToBeat and cuePositionAt snap to the beat grid across sections', () => {
  const timeline = buildTimeline(sampleSong());
  assert.equal(snapToBeat(timeline, 1.13), 1);
  assert.equal(snapToBeat(timeline, 1.3), 1.5);
  assert.equal(snapToBeat(timeline, -0.3), -0.5);
  assert.equal(snapToBeat(timeline, 7.6), 8);
  assert.equal(snapToBeat({ spans: [], clicks: [], cues: [], duration: 0 }, 2.3), 2.3);

  assert.deepEqual(cuePositionAt(timeline, 0.01), {
    sectionIndex: 0,
    sectionId: 'a',
    bar: 1,
    beat: 1,
  });
  assert.deepEqual(cuePositionAt(timeline, 1.1), {
    sectionIndex: 0,
    sectionId: 'a',
    bar: 1,
    beat: 3,
  });
  // 3.9 seconds at the end of section A rounds to beat 4.0, which belongs to section B.
  assert.deepEqual(cuePositionAt(timeline, 3.9), {
    sectionIndex: 1,
    sectionId: 'b',
    bar: 1,
    beat: 1,
  });
  assert.deepEqual(cuePositionAt(timeline, 6.2), {
    sectionIndex: 1,
    sectionId: 'b',
    bar: 1,
    beat: 3,
  });
  assert.deepEqual(cuePositionAt(timeline, 999), {
    sectionIndex: 1,
    sectionId: 'b',
    bar: 1,
    beat: 3,
  });
  assert.equal(cuePositionAt({ spans: [], clicks: [], cues: [], duration: 0 }, 0), null);
});

test('cueBlockWidth follows audio duration and falls back to text', () => {
  assert.equal(cueBlockWidth('Reff', 2, 40), 80);
  assert.equal(cueBlockWidth('Reff', 0.5, 40), 44);
  assert.equal(cueBlockWidth('Reff', 10, 20), 200);
  // Without valid duration: text-based width 84..220px.
  assert.equal(cueBlockWidth('A', undefined, 40), 84);
  assert.equal(
    cueBlockWidth('Reff panjang sekali', 0, 40),
    Math.min(220, Math.max(84, 'Reff panjang sekali'.length * 6.5 + 38)),
  );
  assert.equal(cueBlockWidth('x'.repeat(100), Number.NaN, 40), 220);
});

test('referenceSchedule computes delay, buffer offset, and skips empty sections', () => {
  assert.deepEqual(referenceSchedule(0, 10, 0), { delay: 0, bufferOffset: 0 });
  assert.deepEqual(referenceSchedule(2, 10, 0), { delay: 2, bufferOffset: 0 });
  assert.deepEqual(referenceSchedule(2, 10, 0.5), { delay: 1.5, bufferOffset: 0 });
  assert.deepEqual(referenceSchedule(2, 10, 5), { delay: 0, bufferOffset: 3 });
  assert.deepEqual(referenceSchedule(-2, 10, 0), { delay: 0, bufferOffset: 2 });
  assert.deepEqual(referenceSchedule(12, 10, 0), { delay: 12, bufferOffset: 0 });
  assert.equal(referenceSchedule(0, 10, 10), null);
  assert.equal(referenceSchedule(0, 10, 12), null);
  assert.equal(referenceSchedule(-5, 10, 20), null);
  assert.equal(referenceSchedule(0, 0, 0), null);
});
