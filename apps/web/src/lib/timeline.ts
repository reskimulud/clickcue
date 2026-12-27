import { TICKS_PER_BEAT, type Cue, type Section, type Song } from './types';

export interface SectionSpan {
  section: Section;
  start: number;
  duration: number;
  beatDuration: number;
  beatCount: number;
}

export interface ClickEvent {
  time: number;
  kind: 'accent' | 'beat' | 'sub';
}

export interface CueEvent {
  time: number;
  cue: Cue;
}

export interface Timeline {
  spans: SectionSpan[];
  clicks: ClickEvent[];
  cues: CueEvent[];
  duration: number;
}

export interface TimelinePosition {
  sectionIndex: number;
  bar: number;
  beat: number;
}

export type SnapMode = 'beat' | 'half' | 'off';

export interface CuePosition extends TimelinePosition {
  tick?: number;
  sectionId: string;
}

export interface ReferenceSchedule {
  /** Seconds after timeline start to wait before starting the reference source. */
  delay: number;
  /** Offset inside the reference buffer to start from. */
  bufferOffset: number;
}

/** BPM counts beats of `beatUnit` per minute (e.g. 6/8 at 120 = eighth-note beats). */
export function beatDuration(section: Pick<Section, 'bpm' | 'beatUnit'>): number {
  const safeBpm = Math.max(20, section.bpm || 120);
  return (60 / safeBpm) * (4 / Math.max(1, section.beatUnit));
}

export function sectionDuration(section: Section): number {
  return section.bars * section.beatsPerBar * beatDuration(section);
}

export function buildTimeline(song: Song): Timeline {
  const spans: SectionSpan[] = [];
  let cursor = 0;
  for (const section of song.sections) {
    const bd = beatDuration(section);
    const beatCount = Math.max(0, section.bars) * Math.max(1, section.beatsPerBar);
    const duration = beatCount * bd;
    spans.push({ section, start: cursor, duration, beatDuration: bd, beatCount });
    cursor += duration;
  }

  const indexById = new Map(spans.map((span, index) => [span.section.id, index]));

  const clicks: ClickEvent[] = [];
  for (const span of spans) {
    const { section, start, beatDuration: bd, beatCount } = span;
    const steps = section.subdivision === 2 ? 2 : 1;
    for (let beat = 0; beat < beatCount; beat++) {
      clicks.push({
        time: start + beat * bd,
        kind: beat % section.beatsPerBar === 0 ? 'accent' : 'beat',
      });
      for (let sub = 1; sub < steps; sub++) {
        clicks.push({ time: start + beat * bd + (bd * sub) / steps, kind: 'sub' });
      }
    }
  }
  clicks.sort((a, b) => a.time - b.time);

  const cues: CueEvent[] = [];
  for (const cue of song.cues) {
    const span = spans[indexById.get(cue.sectionId) ?? -1];
    if (!span) continue;
    const bar = Math.min(Math.max(Math.floor(cue.bar), 1), Math.max(1, span.section.bars));
    const beat = Math.min(Math.max(Math.floor(cue.beat), 1), Math.max(1, span.section.beatsPerBar));
    const time =
      span.start +
      ((bar - 1) * span.section.beatsPerBar + (beat - 1) + (cue.tick ?? 0) / TICKS_PER_BEAT) *
        span.beatDuration;
    cues.push({ time, cue });
  }
  cues.sort((a, b) => a.time - b.time);

  return { spans, clicks, cues, duration: cursor };
}

export function positionAt(timeline: Timeline, time: number): TimelinePosition {
  if (timeline.spans.length === 0) return { sectionIndex: -1, bar: 1, beat: 1 };
  const t = Math.min(Math.max(time, 0), Math.max(0, timeline.duration - 1e-6));
  let index = timeline.spans.length - 1;
  for (let i = 0; i < timeline.spans.length; i++) {
    const span = timeline.spans[i]!;
    if (t < span.start + span.duration) {
      index = i;
      break;
    }
  }
  const span = timeline.spans[index]!;
  const local = Math.max(0, t - span.start);
  const beatFloat = local / span.beatDuration;
  const beatsPerBar = Math.max(1, span.section.beatsPerBar);
  const bar = Math.min(span.section.bars, Math.floor(beatFloat / beatsPerBar) + 1);
  const beat = Math.min(beatsPerBar, Math.floor(beatFloat % beatsPerBar) + 1);
  return { sectionIndex: index, bar, beat };
}

export function formatBeat({ beat, tick }: Pick<Cue, 'beat' | 'tick'>) {
  return tick ? beat + ' +' + tick : String(beat);
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Use the local grid, extending the first/last section for reference offsets. */
export function snapToBeat(timeline: Timeline, time: number, mode: SnapMode = 'beat'): number {
  if (!timeline.spans.length) return time;
  const span = timeline.spans[positionAt(timeline, time).sectionIndex]!;
  // Off keeps the full precision of a cue. A finer playhead could skip a
  // newly added cue when its stored tick rounds down.
  const divisions = mode === 'off' ? TICKS_PER_BEAT : mode === 'half' ? 2 : 1;
  const beats = (time - span.start) / span.beatDuration;
  return span.start + (Math.round(beats * divisions) / divisions) * span.beatDuration;
}

/** Cues must start inside the song, even if the ruler snaps to its exclusive end. */
export function cuePositionAt(
  timeline: Timeline,
  time: number,
  mode: SnapMode = 'beat',
): CuePosition | null {
  if (!timeline.spans.length || !Number.isFinite(time)) return null;
  const snapped = Math.max(0, snapToBeat(timeline, time, mode));
  const sectionIndex = positionAt(timeline, snapped).sectionIndex;
  const span = timeline.spans[sectionIndex]!;
  const { beatsPerBar } = span.section;
  const step = mode === 'off' ? 1 : TICKS_PER_BEAT / (mode === 'half' ? 2 : 1);
  const rounded = Math.round(((snapped - span.start) / span.beatDuration) * TICKS_PER_BEAT);
  const next = timeline.spans[sectionIndex + 1];
  if (next && rounded >= span.beatCount * TICKS_PER_BEAT)
    return { sectionIndex: sectionIndex + 1, sectionId: next.section.id, bar: 1, beat: 1 };
  const ticks = Math.min(span.beatCount * TICKS_PER_BEAT - step, rounded);
  const whole = Math.floor(ticks / TICKS_PER_BEAT);
  const tick = ticks % TICKS_PER_BEAT;
  return {
    sectionIndex,
    sectionId: span.section.id,
    bar: Math.floor(whole / beatsPerBar) + 1,
    beat: (whole % beatsPerBar) + 1,
    ...(tick ? { tick } : {}),
  };
}

/** Width in px of a timeline cue block: decoded audio duration when known, else text estimate. */
export function cueBlockWidth(
  text: string,
  durationSec: number | undefined,
  pxPerSecond: number,
): number {
  if (durationSec !== undefined && Number.isFinite(durationSec) && durationSec > 0) {
    return Math.max(44, durationSec * pxPerSecond);
  }
  return Math.min(220, Math.max(84, text.length * 6.5 + 38));
}

/** Where the reference buffer should start when the timeline starts at `timelineStart`. */
export function referenceSchedule(
  referenceOffset: number,
  bufferDuration: number,
  timelineStart: number,
): ReferenceSchedule | null {
  if (!(bufferDuration > 0)) return null;
  const bufferOffset = timelineStart - referenceOffset;
  if (bufferOffset >= bufferDuration - 1e-6) return null;
  if (bufferOffset <= 0) return { delay: -bufferOffset || 0, bufferOffset: 0 };
  return { delay: 0, bufferOffset };
}
