import assert from 'node:assert/strict';
import test from 'node:test';
import { duplicateSection, moveSection } from '../src/lib/sections';
import type { Song } from '../src/lib/types';

const baseSong = (): Song => ({
  title: 'Song',
  sections: [
    { id: 's1', name: 'Verse', bpm: 120, beatsPerBar: 4, beatUnit: 4, bars: 8, subdivision: 1 },
    { id: 's2', name: 'Chorus', bpm: 130, beatsPerBar: 3, beatUnit: 8, bars: 4, subdivision: 2 },
  ],
  cues: [
    {
      id: 'c1',
      sectionId: 's1',
      bar: 2,
      beat: 1,
      text: 'Reff',
      languageCode: 'id-ID',
      voice: '',
      speakingRate: 1,
      gain: 1,
      pan: 0,
      audioKey: 'k1',
    },
    {
      id: 'c2',
      sectionId: 's2',
      bar: 1,
      beat: 1,
      text: 'Bridge',
      languageCode: 'id-ID',
      voice: '',
      speakingRate: 1,
      gain: 1,
      pan: 0,
    },
  ],
  references: [],
  clickGain: 1,
  cueGain: 1,
});

test('duplicateSection appends a prefixed copy with cloned cues', () => {
  const result = duplicateSection(baseSong(), 's1');
  assert.ok(result);
  const copy = result.song.sections.at(-1)!;
  assert.equal(copy.name, 'Copy of Verse');
  assert.notEqual(copy.id, 's1');
  assert.equal(copy.bpm, 120);
  assert.equal(copy.bars, 8);
  assert.equal(copy.subdivision, 1);
  const copiedCue = result.song.cues.find((cue) => cue.sectionId === result.sectionId)!;
  assert.equal(copiedCue.text, 'Reff');
  assert.equal(copiedCue.audioKey, 'k1');
  assert.notEqual(copiedCue.id, 'c1');
  assert.equal(result.song.cues.filter((cue) => cue.sectionId === 's1').length, 1);
});

test('duplicateSection returns null for unknown source and truncates names', () => {
  assert.equal(duplicateSection(baseSong(), 'missing'), null);
  const long = baseSong();
  long.sections[0]!.name = 'A'.repeat(40);
  const result = duplicateSection(long, 's1')!;
  assert.equal(result.song.sections.at(-1)!.name.length, 40);
});

test('moveSection reorders without mutating the original array', () => {
  const song = baseSong();
  const original = song.sections;
  const moved = moveSection(original, 0, 1);
  assert.deepEqual(
    moved.map((section) => section.id),
    ['s2', 's1'],
  );
  assert.deepEqual(
    original.map((section) => section.id),
    ['s1', 's2'],
  );
  assert.equal(moveSection(original, 1, 1), original);
  assert.equal(moveSection(original, -1, 0), original);
  assert.equal(moveSection(original, 0, 5), original);
});
