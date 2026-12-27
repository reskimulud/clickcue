import { useCallback, useEffect, useState, type PointerEvent } from 'react';
import {
  beginDrag,
  editSong,
  endDrag,
  startHistory,
  stepHistory,
  type Direction,
  type ProjectHistory,
} from '@/lib/projectHistory';
import type { Project, Song } from '@/lib/types';
import type { SetSelection } from '../types';

export function useProjectHistory() {
  const [state, setState] = useState<ProjectHistory | null>(null);
  const reset = useCallback((project: Project) => setState(startHistory(project)), []);
  const change = useCallback((update: (prev: ProjectHistory) => ProjectHistory) => {
    setState((prev) => prev && update(prev));
  }, []);

  const setSelection: SetSelection = (value) => {
    change((prev) => {
      const selection = typeof value === 'function' ? value(prev.selection) : value;
      return { ...prev, selection, typing: null };
    });
  };

  function updateSong(update: (song: Song) => Song, field?: string) {
    const typing = field ? { field, time: performance.now() } : null;
    change((prev) => editSong(prev, update(prev.project.song), typing));
  }

  function finishTyping() {
    change((prev) => (prev.typing ? { ...prev, typing: null } : prev));
  }

  function onPointerDownCapture(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('[data-history-drag]')) return;
    const id = event.pointerId;
    change((prev) => beginDrag(prev, id));
  }

  // Section reordering can finish outside the Editor even without pointer capture.
  useEffect(() => {
    function finish(event: globalThis.PointerEvent) {
      change((prev) => endDrag(prev, event.pointerId, event.type === 'pointercancel'));
    }
    function cancel() {
      change((prev) => (prev.drag ? endDrag(prev, prev.drag.pointerId, true) : prev));
    }
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', finish, true);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', finish, true);
      window.removeEventListener('blur', cancel);
    };
  }, [change]);

  return {
    reset,
    project: state?.project,
    selection: state?.selection ?? null,
    setSelection,
    updateSong,
    dragging: Boolean(state?.drag),
    canUndo: Boolean(state?.past.length && !state.drag),
    canRedo: Boolean(state?.future.length && !state.drag),
    targetSong: (direction: Direction) =>
      (direction === 'undo' ? state?.past : state?.future)?.at(-1)?.song,
    step: (direction: Direction) => change((prev) => stepHistory(prev, direction)),
    finishTyping,
    onPointerDownCapture,
  };
}
