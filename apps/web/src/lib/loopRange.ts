import { cuePositionAt, type CuePosition, type Timeline } from './timeline';
import { TICKS_PER_BEAT } from './types';

export type LoopRange = { start: number; end: number };
export type RehearsalRange = { sectionId: string } | { a: CuePosition; b: CuePosition | 'end' };

// Count the actual portion of each local beat, including split beats at A and B.
export function validLoop(timeline: Timeline, { start, end }: LoopRange) {
  if (!(start >= 0 && start < end && end <= timeline.duration)) return false;
  let beats = 0;
  for (const span of timeline.spans) {
    const overlap = Math.min(end, span.start + span.duration) - Math.max(start, span.start);
    if (overlap > 0) beats += overlap / span.beatDuration;
    if (beats >= 1 - 1e-8) return true;
  }
  return false;
}

function timeOf(timeline: Timeline, point: CuePosition) {
  const span = timeline.spans.find((s) => s.section.id === point.sectionId);
  if (!span || point.bar > span.section.bars || point.beat > span.section.beatsPerBar) return NaN;
  const local =
    (point.bar - 1) * span.section.beatsPerBar +
    point.beat -
    1 +
    (point.tick ?? 0) / TICKS_PER_BEAT;
  return span.start + local * span.beatDuration;
}

export function resolveLoop(
  timeline: Timeline,
  range: RehearsalRange | null,
): LoopRange | undefined {
  if (!range) return;
  if ('sectionId' in range) {
    const span = timeline.spans.find((s) => s.section.id === range.sectionId);
    if (span) return { start: span.start, end: span.start + span.duration };
    return;
  }
  const start = timeOf(timeline, range.a);
  const end = range.b === 'end' ? timeline.duration : timeOf(timeline, range.b);
  if (validLoop(timeline, { start, end })) return { start, end };
}

// Store bar/beat anchors so an earlier tempo change cannot shift the passage.
export function customLoop(timeline: Timeline, start: number, end: number): RehearsalRange | null {
  if (!(start >= 0 && start < end && end <= timeline.duration)) return null;
  const a = cuePositionAt(timeline, start, 'off');
  const b = end === timeline.duration ? 'end' : cuePositionAt(timeline, end, 'off');
  if (!a || !b) return null;
  const range = { a, b } as const;
  return resolveLoop(timeline, range) ? range : null;
}
