import { useEffectEvent, useLayoutEffect, useMemo, useState } from 'react';
import type { Timeline, SnapMode } from '@/lib/timeline';
import { customLoop, resolveLoop, type RehearsalRange } from '@/lib/loopRange';
import type { Song } from '@/lib/types';

export function useRehearsal(timeline: Timeline, song: Song, playing: boolean, stop: () => void) {
  const [snap, setSnap] = useState<SnapMode>('beat');
  const [range, setRange] = useState<RehearsalRange | null>(null);
  const [enabled, setEnabled] = useState(false);
  const bounds = useMemo(() => resolveLoop(timeline, range), [timeline, range]);

  // Cancel even an in-flight decode when the arrangement changes. Gain and
  // mute changes still reach the running mixer without restarting playback.
  const offsets = useMemo(
    () => song.references.map((track) => track.sha256 + ':' + track.offset).join(','),
    [song.references],
  );
  if (range && !bounds) {
    setRange(null);
    setEnabled(false);
  }
  const changed = useEffectEvent(() => {
    if (playing) stop();
  });
  useLayoutEffect(() => {
    if (enabled) return () => changed();
  }, [enabled, song.sections, song.cues, offsets]);

  function select(next: RehearsalRange | null, active: boolean) {
    stop();
    setRange(next);
    setEnabled(active);
  }
  function setCustom(start: number, end: number) {
    const next = customLoop(timeline, start, end);
    if (!next) return false;
    select(next, true);
    return true;
  }
  return {
    snap,
    setSnap,
    bounds,
    loop: enabled ? bounds : undefined,
    setCustom,
    toggle: () => {
      if (bounds) select(range, !enabled);
    },
    loopSection: (sectionId: string) => select({ sectionId }, true),
    clear: () => select(null, false),
    disable: () => setEnabled(false),
    reset: () => {
      setEnabled(false);
      setRange(null);
      setSnap('beat');
    },
  };
}
