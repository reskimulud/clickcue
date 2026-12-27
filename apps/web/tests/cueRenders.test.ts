import assert from 'node:assert/strict';
import test from 'node:test';
import { renderIdentity, withRenders, validateCueKeys } from '../src/lib/cueRenders';
import { defaultCue, createDefaultProject } from '../src/lib/types';
import { cueCacheKey } from '../src/lib/tts';
import { editSong, startHistory, stepHistory } from '../src/lib/projectHistory';

test('render results follow the cue and speech inputs across undo, redo and position changes', async () => {
  const project = createDefaultProject();
  const cue = { ...defaultCue(project.song.sections[0]!.id), text: 'Verse' };
  project.song.cues.push(cue);
  const key = await cueCacheKey(cue);
  const renders = new Map([[renderIdentity(cue), key]]);
  const original = startHistory(project);
  for (const patch of [
    { text: 'Chorus' },
    { voice: 'other' },
    { languageCode: 'en-US' },
    { speakingRate: 1.5 },
    { id: 'other' },
  ]) {
    const edited = editSong(original, { ...project.song, cues: [{ ...cue, ...patch }] });
    const undone = stepHistory(edited, 'undo');
    assert.equal(withRenders(undone.project, renders).song.cues[0]!.audioKey, key);
    const redone = stepHistory(undone, 'redo');
    assert.equal(withRenders(redone.project, renders).song.cues[0]!.audioKey, undefined);
  }
  const moved = editSong(original, { ...project.song, cues: [{ ...cue, beat: 2, gain: 0.4 }] });
  assert.deepEqual(withRenders(moved.project, renders).song.cues[0], {
    ...cue,
    beat: 2,
    gain: 0.4,
    audioKey: key,
  });
  assert.equal(withRenders(project, new Map()), project);
  assert.equal(cue.audioKey, undefined);
});

test('a stale saved hash loses its binding without modifying matching or legacy clips', async () => {
  const project = createDefaultProject();
  const cue = { ...defaultCue(project.song.sections[0]!.id), text: 'Start' };
  const audioKey = await cueCacheKey(cue);
  project.song.cues = [
    { ...cue, audioKey },
    { ...cue, audioKey, text: 'End' },
    { ...cue, audioKey: 'old-clip' },
  ];
  const validated = await validateCueKeys(project);
  assert.deepEqual(
    validated.song.cues.map((c) => c.audioKey),
    [audioKey, undefined, 'old-clip'],
  );
  assert.equal(project.song.cues[1]!.audioKey, audioKey);
});
