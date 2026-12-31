import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import type { Command, Menu } from '@/lib/editorCommands';
import type { Timeline } from '@/lib/timeline';
import type { Translate } from '../types';
import type { CueCommands } from './useCueClipboard';
import type { HistoryControls } from './useHistoryControls';
import type { Playback } from './usePlayback';
import type { Sections } from './useSections';
import type { StudioProject } from './useProject';
import { editingText, useEditorShortcuts } from './useEditorShortcuts';

export type CommandProps = {
  state: StudioProject;
  timeline: Timeline;
  controls: HistoryControls;
  commands: CueCommands;
  actions: Sections;
  playback: Playback;
  addCue: () => void;
  tt: Translate;
};
export type Popup = { kind: Menu | 'help'; x: number; y: number };

function contextOf(target: HTMLElement): Menu | undefined {
  if (target.closest('[data-section-id]')) return 'section';
  if (target.closest('[data-cue-id],[data-cue-actions]')) return 'cue';
  if (target.closest('.arrange-ruler,.click-lane,.cue-lane,[data-actions="timeline"]'))
    return 'timeline';
}

// Keep a logical neighbor available when the command removes its opener.
function focusOrigin(anchor: HTMLElement | null, kind: Popup['kind']) {
  const selector = kind === 'cue' ? '[data-cue-id]' : '.ruler-section-name';
  const items = Array.from(document.querySelectorAll<HTMLElement>(selector));
  const index = items.findIndex(
    (item) =>
      item === anchor ||
      (kind === 'section' &&
        item.dataset.sectionId ===
          anchor?.closest<HTMLElement>('[data-section-id]')?.dataset.sectionId),
  );
  return () => {
    if (anchor?.isConnected && !anchor.matches(':disabled')) {
      anchor.focus();
      return;
    }
    const next = document.querySelectorAll<HTMLElement>(selector);
    const neighbor = next[Math.min(index, next.length - 1)];
    const fallback =
      document.querySelector<HTMLElement>('[data-actions="timeline"]') ??
      document.querySelector<HTMLElement>('[data-panel-action="inspector"]') ??
      document.querySelector<HTMLElement>('.responsive-actions button') ??
      document.querySelector<HTMLElement>('.compact-play');
    (neighbor ?? fallback)?.focus();
  };
}

export function useEditorCommands({
  state,
  timeline,
  controls,
  commands,
  actions,
  playback,
  addCue,
  tt,
}: CommandProps) {
  const {
    history,
    project: { song },
  } = state;
  const { selection, dragging } = history;
  const [popup, setPopup] = useState<Popup | null>(null);
  const origin = useRef<(() => void) | null>(null);
  const section = selection?.kind === 'section' ? selection.id : null;
  const index = song.sections.findIndex((s) => s.id === section);
  const mac = typeof navigator !== 'undefined' && /Mac|iPad|iPhone/.test(navigator.platform);

  function enabled(key: Command) {
    if (dragging) return false;
    switch (key) {
      case 'undo':
        return controls.canUndo;
      case 'redo':
        return controls.canRedo;
      case 'addSection':
      case 'help':
        return true;
      case 'addCue':
        return timeline.spans.length > 0;
      case 'paste':
        return commands.canPaste;
      case 'all':
        return timeline.cues.length > 0;
      case 'up':
        return index > 0;
      case 'down':
        return index >= 0 && index < song.sections.length - 1;
      case 'duplicateSection':
      case 'loopSection':
      case 'deleteSection':
        return index >= 0;
      case 'clear':
        return commands.selecting || commands.selected.size > 0;
      default:
        return commands.selected.size > 0;
    }
  }

  function open(kind: Popup['kind'], target: HTMLElement, point?: { x: number; y: number }) {
    if (dragging) return;
    const anchor =
      target.closest<HTMLElement>('button,[tabindex],a') ??
      document.querySelector<HTMLElement>('[data-actions="' + kind + '"]');
    if (!popup) origin.current = focusOrigin(anchor, kind);
    const rect = (anchor ?? target).getBoundingClientRect();
    setPopup({ kind, x: point?.x ?? rect.left, y: point?.y ?? rect.bottom + 5 });
  }

  function contextual(target: HTMLElement, point?: { x: number; y: number }) {
    const kind = contextOf(target);
    if (!kind) return false;
    const cue = target.closest<HTMLElement>('[data-cue-id]')?.dataset.cueId;
    const id = target.closest<HTMLElement>('[data-section-id]')?.dataset.sectionId;
    if (kind === 'cue' && !cue && !commands.selected.size) return false;
    if (cue && !commands.selected.has(cue)) history.setSelection({ kind: 'cue', id: cue });
    if (id && id !== section) history.setSelection({ kind: 'section', id });
    open(kind, target, point);
    return true;
  }
  function onContextMenu(event: MouseEvent) {
    if (dragging || popup || !(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>('button') ?? event.target;
    if (!(target instanceof HTMLElement) || editingText(target)) return;
    if (contextual(target, { x: event.clientX, y: event.clientY })) event.preventDefault();
  }
  function run(key: Command) {
    if (!enabled(key)) return;
    if (key === 'help') {
      open(
        'help',
        document.activeElement instanceof HTMLElement ? document.activeElement : document.body,
      );
      return;
    }
    if (
      !popup &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement.closest('.cue-toolbar') &&
      ['clear', 'cut', 'delete'].includes(key)
    ) {
      origin.current = focusOrigin(document.activeElement, 'cue');
    }
    setPopup(null);
    switch (key) {
      case 'undo':
      case 'redo':
        return controls.run(key);
      case 'addSection':
        return actions.addSection();
      case 'addCue':
        return addCue();
      case 'up':
      case 'down':
        return actions.reorderSection(section!, index + (key === 'up' ? -1 : 1));
      case 'duplicateSection':
        return actions.duplicateSectionById(section!);
      case 'loopSection':
        return playback.rehearsal.loopSection(section!);
      case 'deleteSection':
        return actions.removeSection(section!);
      default:
        return commands.run(key);
    }
  }

  useEditorShortcuts(dragging || !!popup, (key, target, repeat) => {
    if (key === 'menu') return !repeat && contextual(target);
    if (!enabled(key)) return key === 'undo' || key === 'redo';
    if (!repeat || key === 'undo' || key === 'redo') {
      if (key === 'clear') commands.exitSelection();
      run(key);
    }
    return true;
  });

  // A cut or deletion can remove the opener or disable its toolbar button.
  useLayoutEffect(() => {
    if (popup || !origin.current) return;
    origin.current();
    origin.current = null;
  }, [popup, commands.selected]);

  return { popup, open, close: () => setPopup(null), run, enabled, onContextMenu, tt, mac };
}
