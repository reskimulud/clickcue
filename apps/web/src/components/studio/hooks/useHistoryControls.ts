import { useEffect, useEffectEvent } from 'react';
import type { Direction } from '@/lib/projectHistory';
import type { StudioProject } from './useProject';
import type { Playback } from './usePlayback';

export function useHistoryControls(
  { project, history, step }: StudioProject,
  playback: Playback,
  stopPreview: () => void,
  clearReferenceMute: (key: string) => void,
) {
  const { canUndo, canRedo } = history;
  function run(direction: Direction) {
    const target = history.targetSong(direction);
    if (!target || history.dragging || playback.mode !== 'editor') return;
    playback.stopPlayback();
    stopPreview();
    playback.setLiveSection((index) => Math.max(0, Math.min(target.sections.length - 1, index)));
    for (const track of project.song.references) {
      if (!target.references.some((item) => item.sha256 === track.sha256))
        clearReferenceMute(track.sha256);
    }
    step(direction);
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.metaKey === event.ctrlKey
    )
      return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target.closest('textarea,select,input:not([type="range"]),[role="textbox"]'))
    )
      return;
    if (document.querySelector('dialog[open],[aria-modal="true"]')) return;

    const key = event.key.toLowerCase();
    const redo =
      (key === 'z' && event.shiftKey) || (key === 'y' && event.ctrlKey && !event.shiftKey);
    if (!redo && key !== 'z') return;
    event.preventDefault();
    run(redo ? 'redo' : 'undo');
  });

  useEffect(() => {
    if (playback.mode !== 'editor') return;
    const listen = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, [playback.mode]);

  return { canUndo, canRedo, run };
}

export type HistoryControls = ReturnType<typeof useHistoryControls>;
