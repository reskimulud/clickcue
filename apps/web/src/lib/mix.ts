import type { Output } from './outputRouting';
import type { Song } from './types';

export type TrackName = 'click' | 'cue';
export type TrackLevel = TrackName | 'master' | `reference:${string}`;
export type TrackMuted = {
  click: boolean;
  cue: boolean;
  references: Record<string, boolean>;
};

export type Routes = Partial<Record<Exclude<TrackLevel, 'master'>, Output>>;

export interface TrackMix {
  routes?: Routes;
  clickGain: number;
  cueGain: number;
  referenceGains: Record<string, number>;
  muted: TrackMuted;
}

export const TRACK_NAMES: TrackName[] = ['click', 'cue'];
export const MIN_DB = -60;
const defaultMuted = (): TrackMuted => ({ click: false, cue: false, references: {} });

function clampGain(value: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(1.5, Math.max(0, value)) : fallback;
}

export function normalizeMix(mix: TrackMix): TrackMix {
  return {
    routes: mix.routes,
    clickGain: clampGain(mix.clickGain, 1),
    cueGain: clampGain(mix.cueGain, 1),
    referenceGains: Object.fromEntries(
      Object.entries(mix.referenceGains ?? {}).map(([key, value]) => [key, clampGain(value, 0.7)]),
    ),
    muted: {
      click: Boolean(mix.muted?.click),
      cue: Boolean(mix.muted?.cue),
      references: Object.fromEntries(
        Object.entries(mix.muted?.references ?? {}).map(([key, value]) => [key, Boolean(value)]),
      ),
    },
  };
}

export function songMix(song?: Song): TrackMix {
  return {
    clickGain: song?.clickGain ?? 1,
    cueGain: song?.cueGain ?? 1,
    referenceGains: Object.fromEntries(
      song?.references.map((track) => [track.sha256, track.gain]) ?? [],
    ),
    muted: defaultMuted(),
  };
}

export function levelDb(data: Float32Array) {
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i]! * data[i]!;
  const rms = Math.sqrt(sum / data.length);
  if (rms <= 0) return MIN_DB;
  return Math.max(MIN_DB, Math.min(0, 20 * Math.log10(rms)));
}

export function referenceTarget(mix: TrackMix, sha256: string) {
  const gain = mix.referenceGains[sha256] ?? 0.7;
  return gain * (mix.muted.references[sha256] ? 0 : 1);
}

export function trackTargets(mix: TrackMix): Record<TrackName, number> {
  return {
    click: mix.clickGain * (mix.muted.click ? 0 : 1),
    cue: mix.cueGain * (mix.muted.cue ? 0 : 1),
  };
}
