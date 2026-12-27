import { customLoop, resolveLoop } from '../src/lib/loopRange';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultProject, defaultCue } from '../src/lib/types';
import { buildTimeline, cuePositionAt, snapToBeat } from '../src/lib/timeline';
import { buildMcue, parseMcue, sanitizeSong } from '../src/lib/mcue';
import { copyCues, placeCues } from '../src/lib/cueClipboard';

function fixture() {
  const project = createDefaultProject();
  const { song } = project;
  const first = { ...song.sections[0]!, id: 'a', bars: 1 };
  song.sections = [
    first,
    { ...first, id: 'b', bpm: 60, beatUnit: 8, beatsPerBar: 6 },
    { ...first, id: 'c', bpm: 180, beatsPerBar: 3 },
  ];
  song.cues = [
    { ...defaultCue('a'), beat: 4, tick: 480 },
    { ...defaultCue('b'), tick: 120 },
  ];
  return { project, song, timeline: buildTimeline(song) };
}

test('grid follows the local beat across 4/4, 6/8 and 3/4 with a reachable song end', () => {
  const { timeline: t } = fixture();
  assert.equal(snapToBeat(t, 1.76, 'half'), 1.75);
  assert.equal(snapToBeat(t, 1.76), 2);
  assert.equal(snapToBeat(t, 1.7625, 'off'), 1.7625);
  assert.equal(snapToBeat(t, -0.24, 'half'), -0.25);
  assert.equal(snapToBeat(t, 2.17, 'half'), 2.25);
  assert.equal(snapToBeat(t, 5.21, 'half'), 5 + 1 / 6);
  assert.equal(snapToBeat(t, 5.99, 'half'), t.duration);
  assert.equal(cuePositionAt(t, 1.99, 'half')?.sectionId, 'b');
  assert.equal(cuePositionAt(t, 1.99999, 'off')?.sectionId, 'b');
  assert.equal(cuePositionAt(t, 2.0625, 'off')?.tick, 120);
  assert.equal(cuePositionAt(t, t.duration, 'off')?.tick, 959);
  assert.equal(cuePositionAt(t, t.duration, 'half')?.tick, 480);
  assert.equal(cuePositionAt(t, 0, 'off')?.tick, undefined);
});
test('tick precision survives save, reopen and clipboard placement without changing the voice key', () => {
  const { project, song, timeline } = fixture();
  const first = song.cues[0]!;
  first.audioKey = 'tone';
  const audio = { tone: { base64: 'AQ==', mimeType: 'audio/wav' } };
  const saved = parseMcue(buildMcue(project, audio));
  assert.deepEqual(saved.project.song.cues, song.cues);
  assert.deepEqual(saved.audio, audio);
  assert.deepEqual(
    timeline.cues.map((c) => c.time),
    [1.75, 2.0625],
  );
  const clips = copyCues(timeline, new Set(song.cues.map((c) => c.id)), () => true)!;
  const result = placeCues(song, timeline, clips, { playhead: 5.14, snap: 'half' }, () => true)!;
  const copies = result.song.cues.filter((c) => result.ids.includes(c.id));
  assert.deepEqual(
    copies.map((c) => [c.beat, c.tick]),
    [
      [1, 480],
      [2, 120],
    ],
  );
  assert.equal(copies[0]!.audioKey, 'tone');
  assert.equal(
    placeCues(song, timeline, clips, { playhead: 5.8, snap: 'half' }, () => true),
    null,
  );
});
test('legacy or malformed tick fields default to the whole beat', () => {
  const { song } = fixture();
  for (const tick of [undefined, 0, NaN, 3.5, '2', -1, 960]) {
    const [cue] = sanitizeSong({ ...song, cues: [{ ...song.cues[0], tick }] }).cues;
    assert.equal(cue?.tick, undefined);
  }
});

test('loop anchors follow tempo, section moves and song end but reject missing beats', () => {
  const { timeline, song } = fixture();
  const crossing = customLoop(timeline, 1.75, 2.25);
  assert.ok(crossing);
  assert.equal(customLoop(timeline, 1.75, 2.2), null);
  assert.equal(customLoop(timeline, 2, 2), null);
  assert.equal(customLoop(timeline, -1, 2), null);
  assert.equal(customLoop(timeline, 1, 7), null);
  const tail = customLoop(timeline, 2, timeline.duration);
  song.sections[0]!.bpm = 60;
  const edited = buildTimeline(song);
  assert.deepEqual(resolveLoop(edited, crossing), { start: 3.5, end: 4.25 });
  assert.deepEqual(resolveLoop(edited, tail), { start: 4, end: 8 });
  song.sections.reverse();
  const moved = buildTimeline(song);
  assert.equal(resolveLoop(moved, crossing), undefined);
  assert.deepEqual(resolveLoop(moved, { sectionId: 'b' }), { start: 1, end: 4 });
  song.sections.splice(1, 1);
  assert.equal(resolveLoop(buildTimeline(song), tail), undefined);
  assert.equal(resolveLoop(buildTimeline(song), { sectionId: 'b' }), undefined);
});

test('with snap off the playhead does not skip a cue created between ticks', () => {
  const { song, timeline } = fixture();
  const playhead = snapToBeat(timeline, 1.7601, 'off');
  const { bar, beat, tick, sectionId } = cuePositionAt(timeline, playhead, 'off')!;
  song.cues = [{ ...defaultCue(sectionId), bar, beat, tick }];
  const time = buildTimeline(song).cues[0]!.time;
  assert.ok(Math.abs(playhead - time) < 1e-6);
  assert.ok(Math.abs(playhead - 1.7601) <= 0.5 / 960 / 2);
});
