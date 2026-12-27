import type { PlaybackOptions } from './audio';
import { buildTimeline, positionAt } from './timeline';
import { validLoop } from './loopRange';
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

export function playbackStart(options: PlaybackOptions) {
  const timeline = buildTimeline(options.song);
  if (timeline.spans.length === 0) throw new Error('Add at least one song section.');
  const loop = options.startTime === undefined ? undefined : options.loop;
  if (loop && !validLoop(timeline, loop)) throw new RangeError('Invalid loop');
  const targetTime =
    loop?.start ??
    (options.startTime !== undefined
      ? Math.min(Math.max(options.startTime, 0), Math.max(0, timeline.duration - 1e-6))
      : undefined);
  const startIndex =
    targetTime !== undefined
      ? Math.max(0, positionAt(timeline, targetTime).sectionIndex)
      : Math.min(Math.max(options.startSectionIndex, 0), timeline.spans.length - 1);
  const target = timeline.spans[startIndex]!;
  const startAt = targetTime ?? target.start;

  return { timeline, loop, target, startAt };
}
