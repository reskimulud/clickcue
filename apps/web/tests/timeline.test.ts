import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTimeline, formatTime, positionAt, beatDuration } from '../src/lib/timeline';
import type { Song } from '../src/lib/types';

function sampleSong(): Song {
  return {
    title: 'Tes',
    reference: null,
    referenceGain: 0.7,
    sections: [
      { id: 'a', name: 'A', bpm: 120, beatsPerBar: 4, beatUnit: 4, bars: 2, subdivision: 2 },
      { id: 'b', name: 'B', bpm: 60, beatsPerBar: 3, beatUnit: 4, bars: 1, subdivision: 1 },
    ],
    cues: [
      { id: 'c2', sectionId: 'b', bar: 1, beat: 2, text: 'B', languageCode: 'id-ID', voice: '', speakingRate: 1, gain: 1, pan: 0 },
      { id: 'c1', sectionId: 'a', bar: 2, beat: 3, text: 'A', languageCode: 'id-ID', voice: '', speakingRate: 1, gain: 1, pan: 0 },
      { id: 'c3', sectionId: 'b', bar: 99, beat: 99, text: 'clamp', languageCode: 'id-ID', voice: '', speakingRate: 1, gain: 1, pan: 0 },
      { id: 'c4', sectionId: 'hilang', bar: 1, beat: 1, text: 'skip', languageCode: 'id-ID', voice: '', speakingRate: 1, gain: 1, pan: 0 },
    ],
  };
}

test('beatDuration mengikuti beatUnit', () => {
  assert.equal(beatDuration({ bpm: 120, beatUnit: 4 }), 0.5);
  assert.equal(beatDuration({ bpm: 120, beatUnit: 8 }), 0.25);
});

test('timeline menghitung durasi, click, dan posisi cue', () => {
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

test('positionAt memetakan waktu ke bagian, bar, dan ketukan', () => {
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
