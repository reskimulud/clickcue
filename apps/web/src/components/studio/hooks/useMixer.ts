import { useMemo, useState } from 'react';
import type { TrackMix, TrackName, TrackMuted } from '@/lib/audio';
import type { Routes } from '@/lib/mix';
import type { Output } from '@/lib/outputRouting';
import { safeGain, MAX_GAIN } from '../controls';
import type { StudioProject } from './useProject';

export function useMixer({ project, updateSong }: StudioProject) {
  const UNMUTED: TrackMuted = { click: false, cue: false, references: {} };
  const [routes, setRoutes] = useState<Routes>({});
  const [muted, setMuted] = useState<TrackMuted>(UNMUTED);

  const { clickGain, cueGain, references } = project.song;
  const mix = useMemo<TrackMix>(
    () => ({
      clickGain: safeGain(clickGain, 1),
      cueGain: safeGain(cueGain, 1),
      referenceGains: Object.fromEntries(
        references.map((track) => [track.sha256, safeGain(track.gain, 0.7)]),
      ),
      routes,
      muted,
    }),
    [clickGain, cueGain, references, muted, routes],
  );

  function setOutput(key: keyof Routes, output: Output) {
    setRoutes((prev) => {
      const next = { ...prev };
      if (output === 'stereo') delete next[key];
      else next[key] = output;
      return next;
    });
  }

  function clearReferenceMix(sha256: string) {
    setOutput(`reference:${sha256}`, 'stereo');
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
    setTrackGain,
    setReferenceGain,
    toggleMute,
    toggleReferenceMute,
    clearReferenceMix,
    routes,
    setOutput,
    resetRoutes: () => setRoutes({}),
    resetMix() {
      setRoutes({});
      setMuted(UNMUTED);
    },
  };
}

export type Mixer = ReturnType<typeof useMixer>;
