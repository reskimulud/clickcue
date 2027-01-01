import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { Sections } from './useSections';
import type { Playback } from './usePlayback';

export function useSectionOrder(
  selectedId: string | undefined,
  open: boolean,
  { playing, stopPlayback }: Playback,
  reorderSection: Sections['reorderSection'],
) {
  const [dragSectionId, setDragSectionId] = useState<string | null>(null);
  const sectionListRef = useRef<HTMLUListElement | null>(null);
  const sectionItemRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const sectionDragRef = useRef<{ id: string; pointerId: number } | null>(null);
  function handleSectionDragStart(event: ReactPointerEvent<HTMLButtonElement>, id: string) {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    if (playing) stopPlayback();
    sectionDragRef.current = { id, pointerId: event.pointerId };
    setDragSectionId(id);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // pointer capture is optional; window listeners below still receive moves.
    }
  }

  const handleSectionDragMove = useEffectEvent(
    (event: Pick<PointerEvent, 'pointerId' | 'clientY'>) => {
      const drag = sectionDragRef.current;
      const list = sectionListRef.current;
      if (!drag || drag.pointerId !== event.pointerId || !list) return;
      const items = Array.from(list.children) as HTMLElement[];
      if (items.length === 0) return;
      let target = items.findIndex((item) => {
        const rect = item.getBoundingClientRect();
        return event.clientY >= rect.top && event.clientY <= rect.bottom;
      });
      if (target === -1) {
        const first = items[0]!.getBoundingClientRect();
        const last = items[items.length - 1]!.getBoundingClientRect();
        if (event.clientY < first.top) target = 0;
        else if (event.clientY > last.bottom) target = items.length - 1;
      }
      if (target < 0) return;
      reorderSection(drag.id, target);
    },
  );

  function handleSectionDragEnd(event: Pick<PointerEvent, 'pointerId'>) {
    if (sectionDragRef.current?.pointerId !== event.pointerId) return;
    sectionDragRef.current = null;
    setDragSectionId(null);
  }

  useEffect(() => {
    if (open && selectedId)
      sectionItemRefs.current[selectedId]?.scrollIntoView({ block: 'nearest' });
  }, [open, selectedId]);
  useEffect(() => {
    if (!dragSectionId) return;
    const onMove = (event: PointerEvent) => handleSectionDragMove(event);
    const onEnd = (event: PointerEvent) => handleSectionDragEnd(event);
    const onBlur = () => {
      sectionDragRef.current = null;
      setDragSectionId(null);
    };
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [dragSectionId]);

  return { dragSectionId, sectionListRef, sectionItemRefs, handleSectionDragStart };
}
