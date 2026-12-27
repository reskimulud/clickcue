import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { copyCues, placeCues, type CueClipboard } from '@/lib/cueClipboard';
import { cueIds, pickCue, selectCues } from '@/lib/cueSelection';
import type { Cue } from '@/lib/types';
import type { Timeline } from '@/lib/timeline';
import type { StudioMessages } from '../types';
import type { StudioProject } from './useProject';
import type { Cues } from './useCues';
import type { Playback } from './usePlayback';

export type CueAction = 'copy' | 'cut' | 'paste' | 'duplicate' | 'delete' | 'all' | 'clear';

function shortcutTarget(event: KeyboardEvent) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.altKey ||
    event.shiftKey ||
    document.querySelector('dialog[open],[aria-modal="true"]')
  )
    return null;
  const target = event.target;
  if (
    !(target instanceof HTMLElement) ||
    target.isContentEditable ||
    target.closest('textarea,select,input,[role="textbox"]')
  )
    return null;
  if (target.closest('[data-cue-actions],.cue-lane')) return 'cue';
  return target === document.body || target.closest('.editor') ? 'editor' : null;
}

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
        action === 'paste' ? { playhead: playback.playhead } : { after: group.at(-1)! };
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

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (history.dragging) return;
    const target = shortcutTarget(event);
    if (!target) return;
    let action: CueAction | undefined;
    if (event.metaKey !== event.ctrlKey) {
      if (!window.getSelection()?.isCollapsed) return;
      const key = event.key.toLowerCase();
      if (key === 'a' && target === 'cue') action = 'all';
      if (key === 'v' && canPaste) action = 'paste';
      if (selected.size) {
        if (key === 'x') action = 'cut';
        if (key === 'c') action = 'copy';
        if (key === 'd') action = 'duplicate';
      }
    } else if (!event.metaKey) {
      if (event.key === 'Escape' && (selected.size || selecting)) {
        setSelecting(false);
        action = 'clear';
      }
      if (selected.size && (event.key === 'Delete' || event.key === 'Backspace')) action = 'delete';
    }
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) run(action);
  });

  useEffect(() => {
    if (playback.mode !== 'editor') return;
    const listen = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, [playback.mode]);

  return {
    selected,
    group,
    ready,
    selecting,
    canPaste,
    run,
    pick,
    toggleSelecting: () => setSelecting((value) => !value),
    reset: () => {
      setClipboard([]);
      setSelecting(false);
    },
  };
}

export type CueCommands = ReturnType<typeof useCueClipboard>;
