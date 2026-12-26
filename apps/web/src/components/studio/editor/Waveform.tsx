'use client';

import { useEffect, useRef } from 'react';

export default function Waveform({ peaks }: { peaks: number[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#93c5fd';
    const mid = height / 2;
    for (let i = 0; i < peaks.length; i++) {
      const barHeight = Math.max(1, peaks[i]! * (height - 4));
      ctx.fillRect(i, mid - barHeight / 2, 1, barHeight);
    }
  }, [peaks]);

  return (
    <canvas
      ref={canvasRef}
      width={peaks.length}
      height={48}
      className="waveform-canvas"
      aria-hidden="true"
    />
  );
}
