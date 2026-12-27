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

  return { canUndo, canRedo, run };
}

export type HistoryControls = ReturnType<typeof useHistoryControls>;
