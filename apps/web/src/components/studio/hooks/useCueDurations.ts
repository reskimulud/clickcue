import { useEffect, useRef, useState } from 'react';
import type { CueAudio } from '@/lib/types';
import { decodeBase64Duration } from '@/lib/reference';

export function useCueDurations(audioMap: Record<string, CueAudio>) {
  const [cueDurations, setCueDurations] = useState<Record<string, number>>({});
  const pendingDurationsRef = useRef<Set<string>>(new Set());
  // Cue durations live in memory only and drive timeline block widths.
  useEffect(() => {
    for (const [key, item] of Object.entries(audioMap)) {
      if (cueDurations[key] !== undefined || pendingDurationsRef.current.has(key)) continue;
      if (!item?.base64) continue;
      pendingDurationsRef.current.add(key);
      // shortcut: failed decodes are retried only on next audioMap change; width falls back to text.
      decodeBase64Duration(item.base64)
        .then((duration) => {
          if (!Number.isFinite(duration) || duration <= 0) return;
          setCueDurations((prev) =>
            prev[key] === undefined ? { ...prev, [key]: duration } : prev,
          );
        })
        .catch(() => undefined)
        .finally(() => pendingDurationsRef.current.delete(key));
    }
  }, [audioMap, cueDurations]);

  return cueDurations;
}
