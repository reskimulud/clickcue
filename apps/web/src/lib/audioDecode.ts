import { base64ToBytes } from './mcue';
import type { PlaybackOptions } from './audio';
import type { CueEvent } from './timeline';
import type { CueAudio } from './types';

export type PlaybackFailure =
  | { kind: 'cue'; sectionId: string; bar: number; beat: number }
  | { kind: 'reference'; index: number }
  | { kind: 'context' | 'interrupted' };

export class PlaybackError extends Error {
  constructor(readonly failure: PlaybackFailure) {
    super(failure.kind);
    this.name = 'PlaybackError';
  }
}

// Only identical input objects share buffers. A replaced file or re-rendered cue
// can have the same project key. Each run owns its own cancellation signal.
export class AudioCache {
  private readonly cues = new WeakMap<CueAudio, AudioBuffer>();
  private readonly references = new WeakMap<Blob, AudioBuffer>();

  cue(item: CueAudio) {
    return this.cues.get(item);
  }

  reference(file: Blob) {
    return this.references.get(file);
  }

  async prepare(
    ctx: AudioContext,
    signal: AbortSignal,
    options: PlaybackOptions,
    cues: CueEvent[],
    startAt: number,
  ) {
    if (options.clickOnly) return;
    for (const { time, cue } of cues) {
      if (time < startAt - 1e-6 || !cue.audioKey) continue;
      const audio = options.cueAudio[cue.audioKey];
      if (!audio || this.cues.has(audio)) continue;
      try {
        const bytes = base64ToBytes(audio.base64);
        const buffer = await ctx.decodeAudioData(bytes.buffer as ArrayBuffer);
        if (signal.aborted) return;
        this.cues.set(audio, buffer);
      } catch {
        if (signal.aborted) return;
        const { sectionId, bar, beat } = cue;
        throw new PlaybackError({ kind: 'cue', sectionId, bar, beat });
      }
    }
    for (const [index, track] of options.song.references.entries()) {
      const file = options.referenceFiles[track.sha256];
      if (!file || this.references.has(file)) continue;
      try {
        const bytes = await file.arrayBuffer();
        if (signal.aborted) return;
        const buffer = await ctx.decodeAudioData(bytes);
        if (signal.aborted) return;
        this.references.set(file, buffer);
      } catch {
        if (signal.aborted) return;
        throw new PlaybackError({ kind: 'reference', index });
      }
    }
  }
}
