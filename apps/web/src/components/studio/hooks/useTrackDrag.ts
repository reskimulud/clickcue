import {
  useEffect,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { Cue, ReferenceTrack } from '@/lib/types';
import { cuePositionAt, positionAt, snapToBeat, type Timeline } from '@/lib/timeline';
import type { SetSelection } from '../types';
import type { Cues } from './useCues';
import type { Playback } from './usePlayback';
import type { References } from './useReferences';

export function useTrackDrag(
  timeline: Timeline,
  pxPerSecond: number,
  setSelection: SetSelection,
  { playing, stopPlayback, setPlayhead }: Playback,
  { updateCue }: Cues,
  { setReferenceOffset, snapReference }: References,
) {
  const cueDragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startTime: number;
  } | null>(null);
  const refDragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startOffset: number;
  } | null>(null);
  useEffect(() => {
    function cancel() {
      cueDragRef.current = null;
      refDragRef.current = null;
    }
    window.addEventListener('blur', cancel);
    return () => window.removeEventListener('blur', cancel);
  }, []);

  function handleRulerClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (timeline.spans.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const raw = (event.clientX - rect.left) / pxPerSecond;
    const snapped = Math.min(
      Math.max(0, snapToBeat(timeline, raw)),
      Math.max(0, timeline.duration - 1e-6),
    );
    if (playing) stopPlayback();
    setPlayhead(snapped);
    const pos = positionAt(timeline, snapped);
    const section = timeline.spans[pos.sectionIndex]?.section;
    if (section) setSelection({ kind: 'section', id: section.id });
  }

  function handleCuePointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    cue: Cue,
    time: number,
  ) {
    if (!event.isPrimary || event.button !== 0) return;
    event.stopPropagation();
    if (playing) stopPlayback();
    setSelection({ kind: 'cue', id: cue.id });
    event.currentTarget.setPointerCapture(event.pointerId);
    cueDragRef.current = {
      id: cue.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startTime: time,
    };
  }

  function handleCuePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = cueDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const time = drag.startTime + (event.clientX - drag.startX) / pxPerSecond;
    const pos = cuePositionAt(timeline, time);
    if (!pos) return;
    updateCue(drag.id, { sectionId: pos.sectionId, bar: pos.bar, beat: pos.beat });
  }

  function handleCuePointerEnd(event: ReactPointerEvent<HTMLButtonElement>) {
    if (cueDragRef.current?.pointerId === event.pointerId) cueDragRef.current = null;
  }

  function handleRefPointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    track: ReferenceTrack,
  ) {
    if (!event.isPrimary || event.button !== 0) return;
    if (playing) stopPlayback();
    setSelection({ kind: 'reference', id: track.sha256 });
    event.currentTarget.setPointerCapture(event.pointerId);
    refDragRef.current = {
      id: track.sha256,
      pointerId: event.pointerId,
      startX: event.clientX,
      startOffset: track.offset,
    };
  }

  function handleRefPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = refDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    let next = drag.startOffset + (event.clientX - drag.startX) / pxPerSecond;
    if (snapReference) next = snapToBeat(timeline, next);
    setReferenceOffset(drag.id, next);
  }

  function handleRefPointerEnd(event: ReactPointerEvent<HTMLButtonElement>) {
    if (refDragRef.current?.pointerId === event.pointerId) refDragRef.current = null;
  }

  return {
    handleRulerClick,
    handleCuePointerDown,
    handleCuePointerMove,
    handleCuePointerEnd,
    handleRefPointerDown,
    handleRefPointerMove,
    handleRefPointerEnd,
  };
}

export type TrackDrag = ReturnType<typeof useTrackDrag>;
