import { useEffect, useState } from 'react';

export type StudioLayoutKind = 'wide' | 'compact' | 'tablet' | 'phone' | 'landscape';
export type StudioLayout = { kind: StudioLayoutKind; width: number; height: number };

export function measureStudioLayout(width: number, height: number): StudioLayoutKind {
  if (height <= 500 && width > height && width < 1200) return 'landscape';
  if (width <= 720) return 'phone';
  if (width <= 900) return 'tablet';
  if (width < 1200) return 'compact';
  return 'wide';
}

function readLayout(): StudioLayout {
  if (typeof window === 'undefined') return { kind: 'wide', width: 1440, height: 900 };
  const width = window.innerWidth;
  const height = window.innerHeight;
  return { kind: measureStudioLayout(width, height), width, height };
}

export function isResponsiveLayout(kind: StudioLayoutKind) {
  return kind === 'tablet' || kind === 'phone' || kind === 'landscape';
}

export function useStudioLayout() {
  const [layout, setLayout] = useState(readLayout);
  useEffect(() => {
    const update = () => setLayout(readLayout());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return layout;
}
