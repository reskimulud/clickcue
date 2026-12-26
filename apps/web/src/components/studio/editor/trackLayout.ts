import type { Cue, ReferenceTrack } from '@/lib/types';
import { cueBlockWidth, type Timeline } from '@/lib/timeline';
import type { Waveforms } from '../hooks/useWaveforms';

export const RULER_HEIGHT = 40;
export const CLICK_LANE_HEIGHT = 40;
export const DIVIDER_HEIGHT = 20;
export const REF_GROUP_HEIGHT = 30;
export const REF_ADD_HEIGHT = 60;
export const REF_LANE_HEIGHT = 52;
export const REF_LIST_MAX_HEIGHT = REF_LANE_HEIGHT * 3;
export const CUE_ROW_STEP = 42;

export function getTrackLayout(
  timeline: Timeline,
  references: ReferenceTrack[],
  waveforms: Waveforms['waveforms'],
  cueDurations: Record<string, number>,
  pxPerSecond: number,
  placeholder: string,
) {
  const totalDuration = timeline.duration;
  const referenceEnd = references.reduce(
    (end, track) => Math.max(end, track.offset + (waveforms[track.sha256]?.duration ?? 0)),
    0,
  );

  const cueItems: Array<{
    time: number;
    cue: Cue;
    left: number;
    width: number;
    row: number;
  }> = [];
  const cueRowEnds: number[] = [];
  for (const entry of timeline.cues) {
    const text = entry.cue.text.trim() || placeholder;
    const duration = entry.cue.audioKey ? cueDurations[entry.cue.audioKey] : undefined;
    const width = cueBlockWidth(text, duration, pxPerSecond);
    const left = entry.time * pxPerSecond;
    let row = cueRowEnds.findIndex((end) => left >= end + 6);
    if (row === -1) {
      row = cueRowEnds.length;
      cueRowEnds.push(0);
    }
    cueRowEnds[row] = left + width;
    cueItems.push({ time: entry.time, cue: entry.cue, left, width, row });
  }
  const cueLaneHeight = Math.max(1, cueRowEnds.length) * CUE_ROW_STEP + 6;
  const fixedTrackHeight =
    RULER_HEIGHT +
    CLICK_LANE_HEIGHT +
    cueLaneHeight +
    DIVIDER_HEIGHT +
    REF_GROUP_HEIGHT +
    REF_ADD_HEIGHT;
  const refListHeight = Math.min(
    REF_LIST_MAX_HEIGHT,
    Math.max(1, references.length) * REF_LANE_HEIGHT,
  );
  const cueEndPx = cueItems.reduce((end, item) => Math.max(end, item.left + item.width), 0);
  const contentWidth = Math.max(
    320,
    Math.max(totalDuration * pxPerSecond, referenceEnd * pxPerSecond, cueEndPx) + 80,
  );

  return { cueItems, cueLaneHeight, fixedTrackHeight, refListHeight, contentWidth };
}

export type TrackLayout = ReturnType<typeof getTrackLayout>;
