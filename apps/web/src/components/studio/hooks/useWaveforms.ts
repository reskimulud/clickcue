import { useEffect, useRef, useState } from 'react';
import type { ReferenceTrack } from '@/lib/types';
import { decodeReferencePeaks } from '@/lib/reference';

export function useWaveforms(references: ReferenceTrack[], refFiles: Record<string, File>) {
  const [waveforms, setWaveforms] = useState<Record<string, { duration: number; peaks: number[] }>>(
    {},
  );
  const [waveformBusy, setWaveformBusy] = useState<Record<string, boolean>>({});
  const waveformDoneRef = useRef<Set<string>>(new Set());
  const waveformPendingRef = useRef<Set<string>>(new Set());
  // Waveform peaks live in memory only; audio files stay local. Cache is keyed by sha256.
  useEffect(() => {
    for (const track of references) {
      const { sha256 } = track;
      const file = refFiles[sha256];
      if (!file || waveformDoneRef.current.has(sha256) || waveformPendingRef.current.has(sha256)) {
        continue;
      }
      waveformPendingRef.current.add(sha256);
      setWaveformBusy((prev) => ({ ...prev, [sha256]: true }));
      decodeReferencePeaks(file)
        .then((result) => {
          waveformDoneRef.current.add(sha256);
          setWaveforms((prev) => ({ ...prev, [sha256]: result }));
        })
        .catch(() => undefined)
        .finally(() => {
          waveformPendingRef.current.delete(sha256);
          setWaveformBusy((prev) => {
            const next = { ...prev };
            delete next[sha256];
            return next;
          });
        });
    }
  }, [references, refFiles]);

  return { waveforms, waveformBusy };
}

export type Waveforms = ReturnType<typeof useWaveforms>;
