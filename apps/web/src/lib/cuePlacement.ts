import { snapToBeat, type Timeline, type SnapMode } from './timeline';
import { TICKS_PER_BEAT, type Cue } from './types';

// Count musical beats across sections, regardless of their wall-clock durations.
export function cueGrid(timeline: Timeline) {
  let total = 0;
  const spans = timeline.spans.map((span) => {
    const first = total;
    total += span.beatCount;
    return { ...span, first };
  });
  const byId = new Map(spans.map((span) => [span.section.id, span]));

  function beatOf(cue: Cue) {
    const span = byId.get(cue.sectionId);
    if (!span) return NaN;
    const { bars, beatsPerBar } = span.section;
    // Use the same effective slot as buildTimeline after a section is shortened.
    const bar = Math.max(1, Math.min(bars, Math.floor(cue.bar)));
    const beat = Math.max(1, Math.min(beatsPerBar, Math.floor(cue.beat)));
    return span.first + (bar - 1) * beatsPerBar + beat - 1 + (cue.tick ?? 0) / TICKS_PER_BEAT;
  }

  function playheadBeat(time: number, mode: SnapMode = 'beat') {
    if (!Number.isFinite(time) || time < 0 || time >= timeline.duration) return NaN;
    const snapped = snapToBeat(timeline, time, mode);
    const span = spans.find((item) => snapped < item.start + item.duration);
    return span
      ? span.first +
          Math.round(((snapped - span.start) / span.beatDuration) * TICKS_PER_BEAT) / TICKS_PER_BEAT
      : NaN;
  }

  function position(beat: number) {
    const ticks = Math.round(beat * TICKS_PER_BEAT);
    if (!Number.isFinite(ticks) || ticks < 0 || ticks >= total * TICKS_PER_BEAT) return null;
    beat = Math.floor(ticks / TICKS_PER_BEAT);
    const tick = ticks % TICKS_PER_BEAT;
    const span = spans.findLast((item) => item.first <= beat)!;
    const local = beat - span.first;
    return {
      sectionId: span.section.id,
      ...(tick ? { tick } : {}),
      bar: Math.floor(local / span.section.beatsPerBar) + 1,
      beat: (local % span.section.beatsPerBar) + 1,
    };
  }

  return { beatOf, playheadBeat, position };
}
