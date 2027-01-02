'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { UiIcon } from './StudioIcons';

type TooltipPos = { left: number; top: number; up: boolean };

export default function InfoTooltip({ text, label }: { text: string; label: string }) {
  const [pos, setPos] = useState<TooltipPos | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const id = useId();

  function show() {
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const up = rect.top > 140;
    setPos({
      left: Math.min(window.innerWidth - 140, Math.max(140, rect.left + rect.width / 2)),
      top: up ? rect.top - 8 : rect.bottom + 8,
      up,
    });
  }

  function hide() {
    setPos(null);
  }

  useEffect(() => {
    if (!pos) return;
    const onDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) hide();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [pos]);

  return (
    <span className="info-tip" ref={wrapRef} onMouseEnter={show} onMouseLeave={hide}>
      <button
        ref={btnRef}
        type="button"
        className="info-tip-btn"
        aria-label={label}
        aria-describedby={pos ? id : undefined}
        aria-expanded={Boolean(pos)}
        onClick={show}
        onFocus={show}
        onBlur={hide}
      >
        <UiIcon name="info" size={15} />
      </button>
      {pos ? (
        <span
          id={id}
          role="tooltip"
          className="info-tip-pop"
          style={{
            left: pos.left,
            top: pos.top,
            transform: pos.up ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
          }}
        >
          {text}
        </span>
      ) : null}
    </span>
  );
}
