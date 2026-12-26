import { useEffect, useState } from 'react';
import { WaveformQueue, type Waveforms } from '@/lib/waveformQueue';
export type { Waveforms } from '@/lib/waveformQueue';

export function useWaveforms(refFiles: Record<string, File>, starting: boolean) {
  const [snapshot, setSnapshot] = useState<Waveforms>({ waveforms: {}, waveformBusy: {} });
  const [queue] = useState(() => new WaveformQueue(setSnapshot));
  useEffect(() => () => queue.clear(), [queue]);
  useEffect(() => {
    queue.sync(refFiles, starting);
  }, [queue, refFiles, starting]);
  return snapshot;
}
