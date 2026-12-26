import { useMemo, useState } from 'react';
import type { TrackMix, TrackName, TrackMuted } from '@/lib/audio';
import { safeGain, MAX_GAIN } from '../controls';
import type { StudioProject } from './useProject';

export function useMixer({ project, updateSong }: StudioProject) {
  const UNMUTED: TrackMuted = { click: false, cue: false, references: {} };
  const [muted, setMuted] = useState<TrackMuted>(UNMUTED);

  const { clickGain, cueGain, references } = project.song;
  const mix = useMemo<TrackMix>(
    () => ({
      clickGain: safeGain(clickGain, 1),
      cueGain: safeGain(cueGain, 1),
      referenceGains: Object.fromEntries(
        references.map((track) => [track.sha256, safeGain(track.gain, 0.7)]),
      ),
      muted,
    }),
    [clickGain, cueGain, references, muted],
  );

  function clearReferenceMute(sha256: string) {
    setMuted((prev) => {
      if (!(sha256 in prev.references)) return prev;
      const references = { ...prev.references };
      delete references[sha256];
      return { ...prev, references };
    });
  }

  function setTrackGain(track: TrackName, value: number) {
    if (!Number.isFinite(value)) return;
    const clamped = Math.round(Math.min(MAX_GAIN, Math.max(0, value)) * 100) / 100;
    const key = track === 'click' ? 'clickGain' : 'cueGain';
    updateSong((song) => ({ ...song, [key]: clamped }));
  }

  function setReferenceGain(sha256: string, value: number) {
    if (!Number.isFinite(value)) return;
    const gain = Math.round(Math.min(MAX_GAIN, Math.max(0, value)) * 100) / 100;
    updateSong((song) => ({
      ...song,
      references: song.references.map((track) =>
        track.sha256 === sha256 ? { ...track, gain } : track,
      ),
    }));
  }

  function toggleMute(track: TrackName) {
    setMuted((prev) => ({ ...prev, [track]: !prev[track] }));
  }

  function toggleReferenceMute(sha256: string) {
    setMuted((prev) => ({
      ...prev,
      references: {
        ...prev.references,
        [sha256]: !prev.references[sha256],
      },
    }));
  }

  return {
    mix,
    muted,
    setTrackGain,
    setReferenceGain,
    toggleMute,
    toggleReferenceMute,
    clearReferenceMute,
    resetMute: () => setMuted(UNMUTED),
  };
}

export type Mixer = ReturnType<typeof useMixer>;
