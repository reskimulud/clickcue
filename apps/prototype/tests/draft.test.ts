import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeSong } from '../../web/src/lib/mcue';
import { editSong, startHistory, stepHistory } from '../../web/src/lib/projectHistory';
import { createDefaultProject, defaultCue, type Song } from '../../web/src/lib/types';
import { applyDraft, DraftError } from '../src/draft';
import { changesSchema, type Change } from '../src/draftSchema';
import { compareSongs, countVoices } from '../src/draftDiff';
import { describeSong } from '../src/songView';

/** Verse, Chorus and Bridge, with one recorded cue in the verse. */
function sample(): Song {
  const { song } = createDefaultProject();
  const [verse] = song.sections;
  const spoken = { ...defaultCue('verse'), id: 'cue', text: 'Reff', audioKey: 'clip', voice: 'v' };
  return {
    ...song,
    sections: [
      { ...verse, id: 'verse' },
      { ...verse, id: 'chorus', name: 'Chorus' },
      { ...verse, id: 'bridge', name: 'Bridge' },
    ],
    cues: [{ ...spoken, gain: 0.5, pan: -1 }],
    references: [{ name: 'Private demo.wav', size: 9, sha256: 'f', gain: 1, offset: 2 }],
  };
}
const meter = { beatsPerBar: 3, beatUnit: 4, subdivision: 1 } as const;
const section = { name: 'Outro', bpm: 90, bars: 2, ...meter };
const added = { action: 'add_section', id: 'outro', after: 'bridge', ...section } as const;
const cue = { action: 'add_cue', section: 'verse', bar: 8, beat: 1, text: 'Go' } as const;
const spoken = { ...cue, language: 'en-US' } as const;

function problems(changes: Change[], song = sample()) {
  const before = structuredClone(song);
  try {
    applyDraft(song, changes);
  } catch (error) {
    assert.ok(error instanceof DraftError);
    assert.deepEqual(song, before);
    return error.problems;
  }
  return assert.fail('Expected the draft to be refused.');
}

test('a draft edits only what it names', () => {
  const song = sample();
  const before = structuredClone(song);
  const next = applyDraft(song, [
    added,
    { ...spoken, section: 'outro', bar: 2, beat: 3 },
    { action: 'move_section', id: 'chorus', after: null },
    { action: 'update_section', id: 'verse', bpm: 92.5 },
    { action: 'update_cue', id: 'cue', beat: 4, tick: 480 },
    { action: 'remove_section', id: 'bridge' },
  ]);
  assert.deepEqual(song, before);
  assert.deepEqual(
    next.sections.map(({ name, bpm }) => [name, bpm]),
    [
      ['Chorus', 120],
      ['Verse', 92.5],
      ['Outro', 90],
    ],
  );
  // The name an assistant picks is never an id in the song.
  assert.notEqual(next.sections[2].id, 'outro');
  assert.equal(next.cues[1].sectionId, next.sections[2].id);
  assert.deepEqual(next.cues[0], { ...before.cues[0], beat: 4, tick: 480 });
  const { sections: _sections, cues: _cues, ...rest } = next;
  const { sections: _old, cues: _oldCues, ...unchanged } = before;
  assert.deepEqual(rest, unchanged);
  assert.deepEqual(sanitizeSong(next), next);
});

test('changed words lose their recording and a changed language its voice', () => {
  const edit = (change: object) =>
    applyDraft(sample(), [{ action: 'update_cue', id: 'cue', ...change }]).cues[0];
  assert.equal(edit({ bar: 2 }).audioKey, 'clip');
  assert.deepEqual(
    [edit({ text: 'Bridge' }).audioKey, edit({ text: 'Bridge' }).voice],
    [undefined, 'v'],
  );
  assert.deepEqual(
    [edit({ language: 'en-US' }).audioKey, edit({ language: 'en-US' }).voice],
    [undefined, ''],
  );
});

test('every broken reference and position is reported, and the song stays as it was', () => {
  assert.deepEqual(
    problems([
      { ...spoken, section: 'gone' },
      { action: 'update_cue', id: 'gone', text: 'x' },
      { action: 'remove_cue', id: 'gone' },
      { action: 'move_section', id: 'verse', after: 'gone' },
      { ...added, id: 'verse' },
      { action: 'remove_section', id: 'gone' },
      { action: 'move_section', id: 'verse', after: 'verse' },
    ]).map(({ code, change }) => [change, code]),
    [
      [0, 'UNKNOWN_SECTION'],
      [1, 'UNKNOWN_CUE'],
      [2, 'UNKNOWN_CUE'],
      [3, 'UNKNOWN_SECTION'],
      [4, 'SECTION_ID_TAKEN'],
      [5, 'UNKNOWN_SECTION'],
      [6, 'UNKNOWN_SECTION'],
    ],
  );
  const outside = 'CUE_OUTSIDE_SECTION';
  assert.equal(problems([{ ...spoken, bar: 9 }])[0].code, outside);
  assert.equal(problems([{ ...spoken, beat: 5 }])[0].code, outside);
  const late = applyDraft(sample(), [{ action: 'update_cue', id: 'cue', bar: 8 }]);
  // Shortening a section must say what happens to the cues behind its end.
  assert.deepEqual(problems([{ action: 'update_section', id: 'verse', bars: 4 }], late), [
    { code: outside, change: 0, cue: 'cue' },
  ]);
  // A cue that Studio already left outside does not block other work.
  const old = { ...late, sections: late.sections.map((item) => ({ ...item, bars: 4 })) };
  assert.equal(
    applyDraft(old, [{ action: 'update_section', id: 'verse', name: 'Intro' }]).cues[0].bar,
    8,
  );
  const all = ['verse', 'chorus', 'bridge'].map(
    (id) => ({ action: 'remove_section', id }) as const,
  );
  assert.deepEqual(problems(all), [{ code: 'NO_SECTIONS_LEFT' }]);
  const idle = { action: 'update_section', id: 'verse', bpm: 120 } as const;
  assert.deepEqual(problems([idle]), [{ code: 'NOTHING_CHANGED' }]);
});

test('values outside the song model are refused instead of corrected', () => {
  const valid = (change: object) => changesSchema.safeParse([change]).success;
  assert.ok(valid(added) && valid(spoken));
  const wrong = [
    ...[19, 321, '120', NaN].map((bpm) => ({ ...added, bpm })),
    ...[0, 17, 3.5].map((beatsPerBar) => ({ ...added, beatsPerBar })),
    ...[0, 1000].map((bars) => ({ ...added, bars })),
    ...[{ beatUnit: 16 }, { subdivision: 3 }, { name: ' ' }, { name: 'x'.repeat(41) }].map(
      (field) => ({ ...added, ...field }),
    ),
    ...['', '  ', 'x'.repeat(301), 5].map((text) => ({ ...spoken, text })),
    ...['english', 'id_ID', ''].map((language) => ({ ...spoken, language })),
    ...[{ bar: 0 }, { beat: 17 }, { tick: 960 }, { tick: -1 }].map((at) => ({ ...spoken, ...at })),
    // Fields that no assistant may set.
    ...['voice', 'gain', 'pan', 'audioKey', 'speakingRate'].map((field) => ({
      ...spoken,
      [field]: 1,
    })),
    { action: 'update_song', title: 'x' },
    { action: 'update_section', id: 'verse', references: [] },
  ];
  assert.deepEqual(wrong.filter(valid), []);
  assert.equal(changesSchema.safeParse([]).success, false);
  assert.equal(changesSchema.safeParse(Array(201).fill(spoken)).success, false);
  // The widest accepted values still survive Studio's own check unchanged.
  const widest = { bpm: 20, beatsPerBar: 16, beatUnit: 8, bars: 999, subdivision: 2 };
  const next = applyDraft(
    sample(),
    changesSchema.parse([
      { ...added, ...widest, name: 'x'.repeat(40) },
      { ...spoken, section: 'outro', bar: 999, beat: 16, tick: 959, text: 'x'.repeat(300) },
    ]),
  );
  assert.deepEqual(sanitizeSong(next), next);
});

test('an assistant sees the arrangement and none of the private fields', () => {
  const song = { ...sample(), title: 'Unreleased' };
  assert.deepEqual(describeSong(song).cues, [
    { id: 'cue', section: 'verse', bar: 1, beat: 1, tick: 0, text: 'Reff', language: 'id-ID' },
  ]);
  const seen = JSON.stringify(describeSong(song));
  for (const secret of ['Private demo', 'clip', 'gain', 'pan', 'voice', 'offset', 'sha256'])
    assert.ok(!seen.includes(secret), secret);
});

test('the comparison explains each change and counts the characters of equal cues once', () => {
  const song = sample();
  const next = applyDraft(song, [
    { action: 'move_section', id: 'bridge', after: null },
    { action: 'update_cue', id: 'cue', text: 'Verse' },
    spoken,
    { ...spoken, bar: 7 },
  ]);
  const rows = compareSongs(song, next);
  assert.deepEqual(
    rows.map(({ before, after, moved, cues }) => [
      before?.name,
      after?.name,
      moved,
      cues.map((pair) => [pair.before?.text, pair.after?.text, pair.after?.bar]),
    ]),
    [
      ['Bridge', 'Bridge', true, []],
      [
        'Verse',
        'Verse',
        false,
        [
          ['Reff', 'Verse', 1],
          [undefined, 'Go', 7],
          [undefined, 'Go', 8],
        ],
      ],
      ['Chorus', 'Chorus', false, []],
    ],
  );
  assert.deepEqual(countVoices(song, next), { ready: 0, silent: 3, characters: 7 });
  assert.deepEqual(countVoices(song, song), { ready: 0, silent: 0, characters: 0 });
  const shorter = compareSongs(song, applyDraft(song, [{ action: 'remove_section', id: 'verse' }]));
  assert.deepEqual(
    shorter.map(({ before, after, cues }) => [before?.name, after?.name, cues.length]),
    [
      ['Chorus', 'Chorus', 0],
      ['Bridge', 'Bridge', 0],
      ['Verse', undefined, 1],
    ],
  );
  const shifted = applyDraft(song, [{ action: 'update_cue', id: 'cue', section: 'chorus' }]);
  const chorus = compareSongs(song, shifted)[1];
  assert.deepEqual([chorus.cues[0].before?.sectionId, chorus.sameCues], ['verse', 0]);
  assert.equal(compareSongs(song, song)[0].sameCues, 1);
});

test('Studio undoes and repeats a whole draft in one step', () => {
  const project = { ...createDefaultProject(), song: sample() };
  const next = applyDraft(project.song, [added, spoken, { action: 'remove_cue', id: 'cue' }]);
  const applied = editSong(startHistory(project), next);
  assert.equal(applied.past.length, 1);
  const undone = stepHistory(applied, 'undo');
  assert.deepEqual(undone.project.song, project.song);
  assert.deepEqual(stepHistory(undone, 'redo').project.song, next);
});
