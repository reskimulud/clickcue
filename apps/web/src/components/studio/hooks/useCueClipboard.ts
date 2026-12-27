import { useMemo, useState } from 'react';
import { copyCues, placeCues, type CueClipboard } from '@/lib/cueClipboard';
import { cueIds, pickCue, selectCues } from '@/lib/cueSelection';
import type { Cue } from '@/lib/types';
import type { Timeline } from '@/lib/timeline';
import type { StudioMessages } from '../types';
import type { StudioProject } from './useProject';
import type { Cues } from './useCues';
import type { Playback } from './usePlayback';

export type CueAction = 'copy' | 'cut' | 'paste' | 'duplicate' | 'delete' | 'all' | 'clear';

export function useCueClipboard(
  { project, audioMap, history, updateSong }: StudioProject,
  timeline: Timeline,
  playback: Playback,
  cues: Cues,
  { tt, notify }: StudioMessages,
) {
  const { song } = project;
  const { selection, setSelection } = history;
  const [clipboard, setClipboard] = useState<CueClipboard>([]);
  const [selecting, setSelecting] = useState(false);
  const selected = useMemo(() => new Set(cueIds(selection)), [selection]);
  const order = useMemo(() => timeline.cues.map((entry) => entry.cue.id), [timeline]);
  const broken = playback.checks.result.report?.brokenCues;
  const brokenKeys = useMemo(() => {
    const ids = new Set(broken);
    return new Set(
      broken?.length ? song.cues.filter((cue) => ids.has(cue.id)).map((cue) => cue.audioKey) : [],
    );
  }, [broken, song.cues]);
  const hasClip = (key: string) => Boolean(audioMap[key]?.base64) && !brokenKeys.has(key);
  const ready = (cue: Cue) => Boolean(cue.audioKey && hasClip(cue.audioKey));
  const group = useMemo(
    () =>
      selected.size
        ? timeline.cues.filter(({ cue }) => selected.has(cue.id)).map((entry) => entry.cue)
        : [],
    [selected, timeline],
  );
  const canPaste = clipboard.length > 0 && timeline.spans.length > 0;

  function pick(id: string, range: boolean, toggle: boolean) {
    setSelection((prev) =>
      pickCue(order, prev, id, range ? 'range' : toggle || selecting ? 'toggle' : 'single'),
    );
  }

  function run(action: CueAction) {
    if (history.dragging) return;
    if (action === 'clear') {
      setSelection(null);
      return;
    }
    if (action === 'all') {
      setSelection(selectCues(order));
      return;
    }

    if (action === 'delete') {
      if (selected.size) removeSelected();
      return;
    }
    const source = action === 'paste' ? clipboard : copyCues(timeline, selected, ready);
    if (!source?.length) return;
    if (action === 'copy') {
      setClipboard(source);
      notify(tt('cueEdit.copied', source.length));
      return;
    }

    if (action === 'paste' || action === 'duplicate') {
      const target =
        action === 'paste'
          ? { playhead: playback.playhead, snap: playback.rehearsal.snap }
          : { after: group.at(-1)! };
      const result = placeCues(song, timeline, source, target, hasClip);
      if (!result) {
        notify(tt('cueEdit.noSpace'), 'err');
        return;
      }
      playback.stopPlayback();
      cues.stopPreview();
      updateSong(() => result.song);
      setSelection(selectCues(result.ids));
      return;
    }

    setClipboard(source);
    notify(tt('cueEdit.cutCount', source.length));
    removeSelected();
  }

  function removeSelected() {
    playback.stopPlayback();
    cues.stopPreview();
    updateSong((current) => ({
      ...current,
      cues: current.cues.filter((cue) => !selected.has(cue.id)),
    }));
    setSelection(null);
  }

  return {
    selected,
    group,
    ready,
    selecting,
    canPaste,
    run,
    pick,
    exitSelection: () => setSelecting(false),
    toggleSelecting: () => setSelecting((value) => !value),
    reset: () => {
      setClipboard([]);
      setSelecting(false);
    },
  };
}

export type CueCommands = ReturnType<typeof useCueClipboard>;
