import assert from 'node:assert/strict';
import test from 'node:test';
import { copyCues, placeCues } from '../src/lib/cueClipboard';
import { cueGrid } from '../src/lib/cuePlacement';
import { cueIds, pickCue, selectCues } from '../src/lib/cueSelection';
import { buildTimeline } from '../src/lib/timeline';
import { createDefaultProject, defaultCue } from '../src/lib/types';

function fixture() {
  const { song } = createDefaultProject();
  const first = { ...song.sections[0]!, id: 'a', bars: 2 };
  song.sections = [
    first,
    { ...first, id: 'b', beatsPerBar: 6, beatUnit: 8, bpm: 90 },
    { ...first, id: 'c', beatsPerBar: 3, bpm: 150 },
  ];
  const cue = {
    ...defaultCue('a'),
    speakingRate: 1.25,
    pan: -0.5,
    gain: 0.4,
    text: 'Go',
    voice: 'test',
    audioKey: 'clip',
  };
  song.cues = [
    { ...cue, id: 'second', sectionId: 'b', beat: 3 },
    { ...cue, id: 'first', bar: 2, beat: 4 },
    { ...cue, id: 'third', sectionId: 'b', beat: 3 },
  ];
  const timeline = buildTimeline(song);
  const ids = new Set(song.cues.map((c) => c.id));
  const clipboard = copyCues(timeline, ids, (c) => c.id !== 'third')!;
  return { song, timeline, ids, clipboard };
}

test('toggle, range in either direction, stable anchor and clearing selection', () => {
  const order = ['a', 'b', 'c', 'd'];
  const first = pickCue(order, null, 'd', 'single');
  const group = pickCue(order, first, 'a', 'toggle');
  assert.deepEqual(cueIds(group), ['a', 'd']);
  const range = pickCue(order, group, 'c', 'range');
  assert.deepEqual(cueIds(range), ['a', 'b', 'c']);
  assert.deepEqual(pickCue(order, range, 'b', 'range'), selectCues(['a', 'b']));
  assert.deepEqual(cueIds(pickCue(order, first, 'b', 'range')), ['b', 'c', 'd']);
  assert.deepEqual(pickCue(order, group, 'a', 'toggle'), first);
  assert.equal(pickCue(order, first, 'd', 'toggle'), null);
  assert.equal(pickCue(order, first, 'missing', 'single'), first);
});

test('copy in musical order and paste across a meter change, preserving ties and speech', () => {
  const { song, timeline, clipboard } = fixture();
  assert.deepEqual(
    clipboard.map((c) => c.offset),
    [0, 3, 3],
  );
  const grid = cueGrid(timeline);
  const span = timeline.spans[1]!;
  const time = span.start + 11 * span.beatDuration;
  const result = placeCues(song, timeline, clipboard, { playhead: time }, () => true)!;
  const added = result.song.cues.filter((c) => result.ids.includes(c.id));
  assert.deepEqual(
    added.map((c) => [c.sectionId, c.bar, c.beat, c.audioKey]),
    [
      ['b', 2, 6, 'clip'],
      ['c', 1, 3, 'clip'],
      ['c', 1, 3, undefined],
    ],
  );
  assert.deepEqual(result.song.cues.map(grid.beatOf), [7, 10, 10, 19, 22, 22]);
  assert.equal(new Set(result.song.cues.map((c) => c.id)).size, 6);
  assert.deepEqual(added[0], {
    ...song.cues[1],
    id: result.ids[0],
    sectionId: 'b',
    bar: 2,
    beat: 6,
  });
  assert.equal(song.cues.length, 3);
});

test('duplicate after the last selected beat, allow overlap and drop missing clips', () => {
  const { song, timeline, clipboard } = fixture();
  const grid = cueGrid(timeline);
  const copy = placeCues(song, timeline, clipboard, { after: song.cues[0]! }, () => false)!;
  assert.deepEqual(copy.song.cues.slice(-3).map(grid.beatOf), [11, 14, 14]);
  assert.ok(copy.song.cues.slice(-3).every((c) => !c.audioKey));
  const overlap = placeCues(song, timeline, clipboard, { playhead: 3.5 }, () => true)!;
  assert.deepEqual(overlap.song.cues.map(grid.beatOf), [7, 7, 10, 10, 10, 10]);
  assert.equal(overlap.song.cues[0]!.id, 'first');
});

test('invalid placement is atomic including a group that only partially fits', () => {
  const { song, timeline, clipboard, ids } = fixture();
  const before = structuredClone(song);
  const last = timeline.spans.at(-1)!;
  for (const playhead of [
    -1,
    NaN,
    Infinity,
    timeline.duration,
    timeline.duration - last.beatDuration,
  ]) {
    assert.equal(
      placeCues(song, timeline, clipboard, { playhead }, () => true),
      null,
    );
  }
  assert.equal(
    placeCues(song, timeline, [], { playhead: 0 }, () => true),
    null,
  );
  assert.equal(
    copyCues(timeline, ids.add('missing'), () => true),
    null,
  );
  assert.equal(
    copyCues(timeline, new Set(), () => true),
    null,
  );
  assert.deepEqual(song, before);
  assert.equal(cueGrid(buildTimeline({ ...song, sections: [] })).position(0), null);
});
