import type { TrackMix } from '@/lib/audio';
import type { Song } from '@/lib/types';

// Render the timeline before the visitor opts into downloading the demo audio.
// The fixture test checks these positions against the uploaded project.
export const demo = {
  project: '/demo/sound-check.mcue',
  wav: '/demo/stage-drums.wav',
  title: 'Sound Check',
  duration: 24,
  tempo: 120,
  meter: '4/4',
  beats: 48,
  sections: ['Intro', 'Verse', 'Chorus'],
  cues: [
    { text: 'Verse', time: 6 },
    { text: 'Chorus', time: 14 },
  ],
};

export const tracks = ['click', 'cue', 'drums'] as const;
export type Muted = Record<(typeof tracks)[number], boolean>;

export function demoMix(song: Song, muted: Muted): TrackMix {
  const drums = song.references[0]!;
  // Leave headroom when the downbeat and kick peak together. Preserve the project's balance.
  const level = 0.75;
  return {
    clickGain: song.clickGain * level,
    cueGain: song.cueGain * level,
    referenceGains: { [drums.sha256]: drums.gain * level },
    muted: { click: muted.click, cue: muted.cue, references: { [drums.sha256]: muted.drums } },
  };
}
