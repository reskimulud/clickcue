import type { Cue, ReferenceTrack } from '@/lib/types';
import type { StudioLayoutKind } from '../hooks/useStudioLayout';
import { cueBlockWidth, type Timeline } from '@/lib/timeline';
import type { Waveforms } from '../hooks/useWaveforms';

export const RULER_HEIGHT = 48;
export const CLICK_LANE_HEIGHT = 80;
export const DIVIDER_HEIGHT = 8;
export const REF_GROUP_HEIGHT = 48;
export const REF_LANE_HEIGHT = CLICK_LANE_HEIGHT;
export const REF_LIST_MAX_HEIGHT = REF_LANE_HEIGHT * 3;
export const CUE_ROW_STEP = 48;

const laneHeights: Record<StudioLayoutKind, number> = {
  wide: CLICK_LANE_HEIGHT,
  compact: 52,
  tablet: 68,
  phone: 56,
  landscape: 56,
};

export function trackMetrics(layout: StudioLayoutKind = 'wide') {
  return {
    ruler: RULER_HEIGHT,
    click: laneHeights[layout],
    refGroup: REF_GROUP_HEIGHT,
    ref: laneHeights[layout],
    rowStep: CUE_ROW_STEP,
  };
}

export function getTrackLayout(
  timeline: Timeline,
  references: ReferenceTrack[],
  waveforms: Waveforms['waveforms'],
  cueDurations: Record<string, number>,
  pxPerSecond: number,
  placeholder: string,
  layout: StudioLayoutKind = 'wide',
) {
  const metrics = trackMetrics(layout);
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
  const cueRowsHeight = Math.max(1, cueRowEnds.length) * metrics.rowStep;
  const cueLaneHeight =
    layout === 'wide' ? Math.max(metrics.click, cueRowsHeight + 6) : cueRowsHeight + 6;
  const cueInset = (cueLaneHeight - cueRowsHeight) / 2;
  const fixedTrackHeight =
    metrics.ruler + metrics.click + cueLaneHeight + DIVIDER_HEIGHT + metrics.refGroup;
  const refListHeight = Math.min(metrics.ref * 3, Math.max(1, references.length) * metrics.ref);
  const cueEndPx = cueItems.reduce((end, item) => Math.max(end, item.left + item.width), 0);
  const contentWidth = Math.max(
    320,
    Math.max(totalDuration * pxPerSecond, referenceEnd * pxPerSecond, cueEndPx) + 80,
  );

  return {
    cueItems,
    cueLaneHeight,
    cueInset,
    fixedTrackHeight,
    refListHeight,
    contentWidth,
    metrics,
  };
}

export type TrackLayout = ReturnType<typeof getTrackLayout>;
