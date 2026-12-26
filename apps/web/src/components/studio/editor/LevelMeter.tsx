'use client';

import { useEffect, useRef, type RefObject } from 'react';
import type { PlaybackEngine, TrackLevel } from '@/lib/audio';

import { MIN_DB } from '@/lib/mix';
import { MeterScheduler } from '@/lib/meterScheduler';

const meters = new MeterScheduler();

export default function LevelMeter({
  engineRef,
  source,
  active,
  vertical = false,
}: {
  engineRef: RefObject<PlaybackEngine | null>;
  source: TrackLevel;
  active: boolean;
  vertical?: boolean;
}) {
  const fillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fill = fillRef.current;
    if (!fill) return;
    const scale = vertical ? 'scaleY' : 'scaleX';
    if (!active) {
      fill.style.transform = `${scale}(0)`;
      return;
    }
    let shown = 0;
    let previous = '';
    let visible = true;
    const observer =
      source.startsWith('reference:') && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            visible = entries.at(-1)?.isIntersecting ?? true;
          })
        : null;
    // Observe the outer meter. A silent fill can have a zero-width transform.
    if (fill.parentElement) observer?.observe(fill.parentElement);
    const unsubscribe = meters.subscribe((elapsed) => {
      if (!visible) return;
      const db = engineRef.current?.getLevel(source) ?? MIN_DB;
      const target = Math.max(0, Math.min(1, (db - MIN_DB) / -MIN_DB));
      // Preserve the old 0.04 per 60 Hz frame decay at other frame rates.
      shown = Math.max(target, shown - 0.0024 * elapsed);
      const value = shown.toFixed(3);
      if (value !== previous) fill.style.transform = `${scale}(${value})`;
      previous = value;
    });
    return () => {
      unsubscribe();
      observer?.disconnect();
    };
  }, [active, engineRef, source, vertical]);

  const tone = source.startsWith('reference:') ? 'reference' : source;
  return (
    <div
      className={`meter meter-${tone} ${vertical ? 'meter-vertical' : 'meter-horizontal'}`}
      aria-hidden="true"
    >
      <div ref={fillRef} className="meter-fill" />
    </div>
  );
}
