'use client';

import { useEffect, useRef, type RefObject } from 'react';
import type { PlaybackEngine, TrackLevel } from '@/lib/audio';

const MIN_DB = -60;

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
    let frame = 0;
    let shown = 0;
    const tick = () => {
      const db = engineRef.current?.getLevel(source) ?? MIN_DB;
      const target = Math.max(0, Math.min(1, (db - MIN_DB) / -MIN_DB));
      // Simple decay so the meter stays readable between frames.
      shown = target > shown ? target : Math.max(target, shown - 0.04);
      fill.style.transform = `${scale}(${shown.toFixed(3)})`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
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
