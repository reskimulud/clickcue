import { runLimited } from './decodeQueue';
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
  private references = new WeakMap<Blob, AudioBuffer>();

  // React can retain previous file objects after a project change. Drop the
  // associated PCM immediately while keeping unchanged inputs warm.
  retainReferences(files: Record<string, Blob>) {
    const keep = new WeakMap<Blob, AudioBuffer>();
    for (const file of Object.values(files)) {
      const buffer = this.references.get(file);
      if (buffer) keep.set(file, buffer);
    }
    this.references = keep;
  }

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
    // Bound transient input copies more tightly for large files. Encoded size
    // is only a hint and cannot predict the size of decoded PCM.
    const concurrency = Object.values(options.referenceFiles).some(
      (file) => file.size > 8 * 2 ** 20,
    )
      ? 2
      : 4;
    await runLimited(options.song.references, concurrency, signal, async (track, index) => {
      const file = options.referenceFiles[track.sha256];
      if (!file || this.references.has(file)) return;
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
    });
  }
}
