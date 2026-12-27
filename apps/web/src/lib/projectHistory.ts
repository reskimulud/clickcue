import type { Project, Song } from './types';

export type Selection =
  | { kind: 'cue'; id: string }
  | { kind: 'cues'; ids: string[]; anchor: string }
  | { kind: 'section'; id: string }
  | { kind: 'reference'; id: string | null }
  | null;

export const HISTORY_LIMIT = 100;
export const HISTORY_BYTES = 8 * 1024 * 1024;
const TYPING_MS = 600;

type Snapshot = { song: Song; selection: Selection };
type Entry = Snapshot & { bytes: number };
type Typing = { field: string; time: number };

export interface ProjectHistory {
  project: Project;
  selection: Selection;
  past: Entry[];
  future: Entry[];
  typing: Typing | null;
  drag: { pointerId: number; before: Snapshot } | null;
}

export function startHistory(project: Project): ProjectHistory {
  return { project, selection: null, past: [], future: [], typing: null, drag: null };
}

function snapshot(state: ProjectHistory): Snapshot {
  return { song: state.project.song, selection: state.selection };
}

// Estimate UTF-16 JSON payload only at transaction boundaries. Unchanged records
// share their original objects, so this deliberately charges shared data twice.
function append(stack: Entry[], item: Snapshot, other: Entry[] = []) {
  const bytes = JSON.stringify(item).length * 2;
  const next = [...stack, { ...item, bytes }];
  let total = [...next, ...other].reduce((sum, entry) => sum + entry.bytes, 0);
  while (next.length && (next.length + other.length > HISTORY_LIMIT || total > HISTORY_BYTES)) {
    // On history traversal, prefer the immediate inverse over a distant step.
    if (next.length === 1 && other.length) total -= other.shift()!.bytes;
    else total -= next.shift()!.bytes;
  }
  return next;
}

function equalRows<T extends object>(left: T[], right: T[]) {
  return (
    left === right ||
    (left.length === right.length &&
      left.every(
        (row, index) =>
          row === right[index] || JSON.stringify(row) === JSON.stringify(right[index]),
      ))
  );
}

function sameSong(a: Song, b: Song) {
  return (
    a === b ||
    (a.title === b.title &&
      a.clickGain === b.clickGain &&
      a.cueGain === b.cueGain &&
      equalRows(a.sections, b.sections) &&
      equalRows(a.cues, b.cues) &&
      equalRows(a.references, b.references))
  );
}

export function editSong(
  state: ProjectHistory,
  song: Song,
  typing: Typing | null = null,
): ProjectHistory {
  if (sameSong(state.project.song, song)) return state;
  const project = { ...state.project, song };
  if (state.drag) return { ...state, project };

  const merge =
    typing && state.typing?.field === typing.field && typing.time - state.typing.time <= TYPING_MS;
  const past = merge ? state.past : append(state.past, snapshot(state));
  const baseline = past.at(-1);
  if (merge && baseline && sameSong(baseline.song, song)) {
    return { ...state, project, past: past.slice(0, -1), typing: null };
  }
  return { ...state, project, past, future: [], typing };
}

export function beginDrag(state: ProjectHistory, pointerId: number): ProjectHistory {
  if (state.drag) return state;
  return { ...state, drag: { pointerId, before: snapshot(state) }, typing: null };
}

export function endDrag(state: ProjectHistory, pointerId: number, cancel = false): ProjectHistory {
  if (state.drag?.pointerId !== pointerId) return state;
  const { before } = state.drag;
  const next = { ...state, drag: null };
  if (cancel)
    return {
      ...next,
      project: { ...state.project, song: before.song },
      selection: before.selection,
    };
  if (sameSong(before.song, state.project.song)) return next;
  return { ...next, past: append(state.past, before), future: [] };
}

export type Direction = 'undo' | 'redo';

export function stepHistory(state: ProjectHistory, direction: Direction): ProjectHistory {
  const undo = direction === 'undo';
  const from = undo ? state.past : state.future;
  const target = from.at(-1);
  if (!target || state.drag) return state;
  const remaining = from.slice(0, -1);
  const destination = append(undo ? state.future : state.past, snapshot(state), remaining);
  return {
    ...state,
    project: { ...state.project, song: target.song },
    selection: target.selection,
    past: undo ? remaining : destination,
    future: undo ? destination : remaining,
    typing: null,
  };
}
