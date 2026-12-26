import { PlaybackError } from './audioDecode';

// A browser may leave resume pending while autoplay is blocked. A late
// resolution must never start a run after the performer has moved on.
export async function resumeAudio(ctx: AudioContext, signal: AbortSignal) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel!: () => void;
  const cancelled = new Promise<void>((resolve) => {
    cancel = resolve;
  });
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const resumed = ctx.resume();
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new PlaybackError({ kind: 'context' })), 8000);
    });
    await Promise.race([resumed, timeout, cancelled]);
    if (!signal.aborted && ctx.state !== 'running') throw new PlaybackError({ kind: 'context' });
  } catch {
    throw new PlaybackError({ kind: 'context' });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}
