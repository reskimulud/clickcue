import assert from 'node:assert/strict';
import test from 'node:test';
import { toCloudSong } from '../src/contracts/song.js';
import { applyDraft, DraftError } from '../src/contracts/draft.js';
import { changesSchema, proposalInput, type Change } from '../src/mcp/draft.dto.js';
import { describeSong } from '../src/contracts/song-view.js';
import { attempt } from './song-fixture.js';

function sample() {
  const raw = attempt('', { voice: 'a'.repeat(64) });
  raw.song.cues[0].voice = 'id-ID-Private';
  return toCloudSong(raw.song, raw.clips).song;
}

const intro = {
  action: 'add_section',
  id: 'intro',
  name: 'Intro',
  after: null,
  bars: 2,
  bpm: 120,
  beatsPerBar: 3,
  beatUnit: 8,
  subdivision: 2,
} as const;
const cue = {
  action: 'add_cue',
  section: 'verse',
  bar: 1,
  beat: 2,
  language: 'en-US',
  text: 'Start',
} as const;
const update = { action: 'update_section', id: 'verse', bpm: 100 } as const;

test('drafts allow only the seven edit shapes and bounded values', () => {
  const good = [
    intro,
    cue,
    { ...cue, tick: 959 },
    { ...update, bpm: 320, bars: 999, beatsPerBar: 16 },
  ];
  assert.equal(changesSchema.parse(good).length, 4);
  assert.equal(changesSchema.parse(Array(200).fill(update)).length, 200);
  for (const bad of [
    [],
    Array(201).fill(cue),
    null,
    {},
    ...[
      { ...cue, voice: 'id-ID' },
      { ...cue, language: 'id_ID' },
      { ...cue, audioKey: 'clip' },
      { ...cue, tick: -1 },
      { ...cue, tick: 960 },
      { ...cue, beat: 1.5 },
      { ...cue, text: 'x'.repeat(301) },
      { ...cue, text: '  ' },
      { ...cue, text: 'a\0b' },
      { ...cue, text: '\uD800' },
      { ...intro, bpm: 19 },
      { ...intro, bpm: 321 },
      { ...intro, bars: 0 },
      { ...intro, subdivision: 3 },
      { ...intro, name: 'x'.repeat(41) },
      { ...intro, beatUnit: 2 },
      { ...intro, beatsPerBar: 17 },
      { ...update, gain: 0 },
      { ...update, references: [] },
      { action: 'apply_draft' },
    ].map((change) => [intro, change]),
  ])
    assert.equal(changesSchema.safeParse(bad).success, false);
  const input = { song: 'project', version: 'head', changes: good };
  assert.ok(proposalInput.safeParse(input).success);
  assert.ok(!proposalInput.safeParse({ ...input, client: 'other' }).success);
});

test('edits target the copy in order, keep private settings and invalidate only changed speech', () => {
  const song = sample();
  const original = structuredClone(song);
  const next = applyDraft(song, [
    intro,
    { ...cue, section: 'intro', tick: 959 },
    update,
    { action: 'move_section', id: 'intro', after: 'verse' },
    { action: 'update_cue', id: 'voice', section: 'intro', bar: 2, beat: 3, tick: 0 },
  ]);
  assert.deepEqual(song, original);
  assert.equal(next.sections[0].bpm, 100);
  assert.equal(next.sections[1].id, 'intro');
  assert.deepEqual(next.references, original.references);
  assert.deepEqual(
    next.cues.map((c) => c.id),
    ['voice', 'change-1'],
  );
  assert.equal(next.cues[0].sectionId, 'intro');
  assert.equal(next.cues[0].tick, undefined);
  assert.ok('audioKey' in next.cues[0]);
  const changed = applyDraft(next, [{ action: 'update_cue', id: 'voice', text: 'Other' }]);
  assert.equal(changed.cues[0].voice, 'id-ID-Private');
  assert.ok(!('audioKey' in changed.cues[0]));
  const language = applyDraft(next, [{ action: 'update_cue', id: 'voice', language: 'en-US' }]);
  assert.equal(language.cues[0].voice, '');
  assert.ok(!('audioKey' in language.cues[0]));
  assert.equal(applyDraft(next, [{ action: 'remove_cue', id: 'voice' }]).cues.length, 1);
  assert.equal(applyDraft(next, [{ action: 'remove_section', id: 'intro' }]).cues.length, 0);
});

test('semantic failures report the change index without partially applying valid edits', () => {
  const song = sample();
  const before = structuredClone(song);
  const check = (changes: Change[], codes: string[]) =>
    assert.throws(
      () => applyDraft(song, changes),
      (error) => {
        assert.ok(error instanceof DraftError);
        assert.deepEqual(
          error.problems.map((item) => item.code),
          codes,
        );
        return true;
      },
    );
  check(
    [
      update,
      { action: 'move_section', id: 'verse', after: 'verse' },
      { action: 'remove_cue', id: 'absent' },
      { ...intro, id: 'verse' },
      { ...intro, after: 'missing' },
      { ...cue, section: 'gone' },
      { ...update, id: 'gone' },
    ],
    [
      'UNKNOWN_SECTION',
      'UNKNOWN_CUE',
      'SECTION_ID_TAKEN',
      'UNKNOWN_SECTION',
      'UNKNOWN_SECTION',
      'UNKNOWN_SECTION',
    ],
  );
  check([{ action: 'remove_section', id: 'verse' }], ['NO_SECTIONS_LEFT']);
  check([{ ...update, bpm: 120 }], ['NOTHING_CHANGED']);
  check([update, { ...cue, bar: 5 }], ['CUE_OUTSIDE_SECTION']);
  check([{ ...update, beatsPerBar: 1 }], ['CUE_OUTSIDE_SECTION']);
  assert.deepEqual(song, before);
  const fixed = applyDraft(song, [
    { ...update, beatsPerBar: 1 },
    { action: 'update_cue', id: 'voice', beat: 1 },
  ]);
  assert.equal(fixed.cues[0].beat, 1);
  song.cues[0].id = 'change-0';
  check([cue], ['CUE_ID_TAKEN']);
});

test('timings cross meter changes, flag overlaps and omit every audio and reference field', () => {
  const song = applyDraft(sample(), [intro, { ...cue, section: 'intro', bar: 2, beat: 3 }]);
  const other = { ...song.cues[1], audioKey: 'intro-clip' };
  song.cues[1] = other;
  const data = describeSong(
    song,
    new Map([
      ['intro-clip', 1000],
      ['voice', 9000],
    ]),
  );
  assert.equal(data.cues[0].ends, null);
  assert.equal(data.cues[1].seconds, 1);
  assert.deepEqual(data.cues[1].ends, { section: 'verse', bar: 1, beat: 2, tick: 480 });
  assert.equal(data.cues[1].overlaps, 'voice');
  assert.doesNotMatch(
    JSON.stringify(data),
    /Private|intro-clip|audioKey|speakingRate|clickGain|cueGain|sha256|reference|gain|pan/,
  );
  assert.deepEqual(describeSong(song, new Map([['intro-clip', 250]])).cues[1].ends, {
    section: 'verse',
    bar: 1,
    beat: 1,
    tick: 0,
  });
});
