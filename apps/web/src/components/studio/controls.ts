import type { CSSProperties } from 'react';

export const MAX_REFERENCE_OFFSET = 3600;
export const MAX_GAIN = 1.5;
export function numberOr(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function safeGain(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(MAX_GAIN, Math.max(0, parsed));
}

export function rangeFill(value: number, min: number, max: number): CSSProperties {
  const percent = ((value - min) / (max - min)) * 100;
  return { '--fill': `${Math.min(100, Math.max(0, percent))}%` } as CSSProperties;
}
