import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultProject, defaultCue } from '../src/lib/types';
import {
  startHistory,
  editSong,
  stepHistory,
  beginDrag,
  endDrag,
  HISTORY_BYTES,
  HISTORY_LIMIT,
} from '../src/lib/projectHistory';

function fresh() {
  return startHistory(createDefaultProject());
}

test('a section and its rendered cue are restored together with the selected identity', () => {
  const project = createDefaultProject();
  const cue = { ...defaultCue(project.song.sections[0]!.id), text: 'Verse', audioKey: 'clip' };
  project.song.cues.push(cue);
  const selection = { kind: 'cue' as const, id: cue.id };
  const initial = { ...startHistory(project), selection };
  const deleted = {
    ...editSong(initial, { ...project.song, sections: [], cues: [] }),
    selection: null,
  };
  const undo = stepHistory(deleted, 'undo');
  assert.equal(undo.project.song, project.song);
  assert.equal(undo.project.song.cues[0], cue);
  assert.deepEqual(undo.selection, selection);
  const redo = stepHistory(undo, 'redo');
  assert.equal(redo.selection, null);
  assert.deepEqual(redo.project.song.cues, []);
  assert.equal(stepHistory(redo, 'redo'), redo);
  assert.equal(startHistory(undo.project).past.length, 0);
});

test('same field merges up to 600 ms, other fields and branching edits create boundaries', () => {
  let state = fresh();
  const type = (title: string, time: number, field = 'title') => {
    state = editSong(state, { ...state.project.song, title }, { time, field });
  };
  type('a', 0);
  type('ab', 600);
  type('abc', 1201);
  type('abcd', 1202, 'other');
  assert.equal(state.past.length, 3);
  state = stepHistory(state, 'undo');
  assert.equal(state.project.song.title, 'abc');
  state = stepHistory(state, 'undo');
  assert.equal(state.project.song.title, 'ab');
  const song = state.project.song;
  assert.equal(editSong(state, { ...song, sections: song.sections.map((s) => ({ ...s })) }), state);
  assert.equal(state.future.length, 2);
  type('branch', 1300);
  assert.equal(state.future.length, 0);
  type('ab', 1400);
  assert.equal(state.past.length, 1);
});

test('gesture preview commits once, cancellation and a round trip preserve redo', () => {
  let state = fresh();
  const initial = state.project.song;
  state = beginDrag(state, 1);
  for (let i = 1; i <= 80; i++) state = editSong(state, { ...initial, cueGain: i / 100 });
  assert.equal(state.past.length, 0);
  assert.equal(stepHistory(state, 'undo'), state);
  assert.equal(endDrag(state, 2), state);
  state = endDrag(state, 1);
  assert.equal(state.past.length, 1);
  state = stepHistory(state, 'undo');
  assert.equal(state.project.song, initial);
  const moved = editSong(beginDrag(state, 2), { ...initial, clickGain: 0 });
  const cancelled = endDrag(moved, 2, true);
  assert.equal(cancelled.project.song, initial);
  assert.deepEqual(endDrag(editSong(moved, initial), 2), state);
  assert.equal(stepHistory(cancelled, 'redo').project.song.cueGain, 0.8);
});

test('both stacks share the transaction and byte limits, excluding project audio metadata', () => {
  let state = fresh();
  for (let i = 0; i < 130; i++)
    state = editSong(state, { ...state.project.song, title: String(i) });
  assert.equal(state.past.length, HISTORY_LIMIT);
  assert.equal(state.past[0]!.song.title, '29');
  assert.deepEqual(Object.keys(state.past[0]!).sort(), ['bytes', 'selection', 'song']);
  const cue = defaultCue(state.project.song.sections[0]!.id);
  const cues = Array.from({ length: 500 }, (_, i) => ({
    ...cue,
    id: String(i),
    text: 'x'.repeat(300),
  }));
  for (let i = 0; i < 30; i++)
    state = editSong(state, { ...state.project.song, cues, title: String(i) });
  assert.ok(state.past.length > 1 && state.past.length < 30);
  for (let i = 0; i < 4; i++) state = stepHistory(state, 'undo');
  assert.ok(
    [...state.past, ...state.future].reduce((n, entry) => n + entry.bytes, 0) <= HISTORY_BYTES,
  );
  assert.equal(state.future.length, 4);
});

test('a larger current song keeps immediate redo within the shared byte budget', () => {
  let state = fresh();
  const cue = defaultCue(state.project.song.sections[0]!.id);
  const cues = Array.from({ length: 500 }, (_, i) => ({
    ...cue,
    id: String(i),
    text: 'x'.repeat(300),
  }));
  for (let i = 0; i < 30; i++)
    state = editSong(state, { ...state.project.song, cues, title: String(i) });
  const larger = {
    ...state.project.song,
    cues: [...cues, ...cues.map((c) => ({ ...c, id: 'other' + c.id }))],
  };
  const before = editSong(state, larger);
  const undone = stepHistory(before, 'undo');
  assert.equal(undone.future.length, 1);
  assert.ok(undone.past.length < before.past.length - 1);
  assert.equal(stepHistory(undone, 'redo').project.song, larger);
});
