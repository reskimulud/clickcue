import type { ClickEvent, Timeline } from './timeline';
import type { Cue } from './types';
import type { LoopRange } from './loopRange';

type ReferenceEvent = {
  kind: 'reference';
  time: number;
  offset: number;
  buffer: AudioBuffer;
  dest: AudioNode;
};
type Event = ClickEvent | { kind: 'cue'; time: number; cue: Cue } | ReferenceEvent;

export function score(timeline: Timeline, start: number, end: number, clickOnly = false): Event[] {
  const inside = ({ time }: { time: number }) => time >= start - 1e-6 && time < end - 1e-6;
  return [
    ...timeline.clicks.filter(inside),
    ...(clickOnly
      ? []
      : timeline.cues.filter(inside).map((entry) => ({ ...entry, kind: 'cue' as const }))),
  ];
}

// Keep one cursor across lookahead windows. Never restart the context or
// accumulate rounded intervals from the previous pass.
export function scheduler(
  events: Event[],
  origin: number,
  loop: LoopRange | undefined,
  emit: (event: Event, when: number, end: number, late: number) => void,
) {
  events.sort((a, b) => a.time - b.time);
  let pointer = 0;
  let cycle = 0;
  const period = loop ? loop.end - loop.start : 0;
  return (now: number, horizon: number) => {
    if (!events.length) return;
    if (loop) {
      const current = Math.floor((now - origin - loop.start) / period);
      if (current > cycle) {
        cycle = current;
        pointer = 0;
      }
    }
    while (pointer < events.length) {
      const event = events[pointer]!;
      const base = origin + cycle * period;
      const due = base + event.time;
      if (due > horizon) return;
      const end = loop ? base + loop.end : Infinity;
      const when = Math.max(due, now + 0.005);
      // After a stalled timer, seek the active reference and skip stale attacks.
      if (when < end && (!loop || due >= now - 0.025 || event.kind === 'reference')) {
        emit(event, when, end, when - due);
      }
      pointer++;
      if (loop && pointer === events.length) {
        cycle++;
        pointer = 0;
      }
    }
  };
}

export function startReference(
  ctx: AudioContext,
  event: ReferenceEvent,
  when: number,
  end: number,
  late = 0,
) {
  const offset = event.offset + late;
  if (offset >= event.buffer.duration) return;
  const source = ctx.createBufferSource();
  source.buffer = event.buffer;
  if (Number.isFinite(end)) {
    const gain = ctx.createGain();
    source.connect(gain).connect(event.dest);
    const fade = Math.min(0.003, (end - when) / 3);
    if (offset > 0) {
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(1, when + fade);
    }
    fadeOut(gain.gain, 1, when, end);
  } else source.connect(event.dest);
  source.start(when, offset);
  if (Number.isFinite(end)) source.stop(end);
  return source;
}

export function fadeOut(gain: AudioParam, level: number, when: number, end: number) {
  if (!Number.isFinite(end)) return;
  const fade = Math.min(0.003, (end - when) / 3);
  gain.setValueAtTime(level, end - fade);
  gain.linearRampToValueAtTime(0, end);
}
