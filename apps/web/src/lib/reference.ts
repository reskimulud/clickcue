import { base64ToBytes } from './mcue';

function offlineContext(): OfflineAudioContext {
  const win = window as typeof window & {
    webkitOfflineAudioContext?: typeof OfflineAudioContext;
  };
  const OfflineCtor =
    typeof OfflineAudioContext !== 'undefined'
      ? OfflineAudioContext
      : win.webkitOfflineAudioContext;
  if (!OfflineCtor) throw new Error('Browser audio decoder unavailable.');
  return new OfflineCtor(1, 1, 44100);
}

/** Downsamples channel data into 0..1 peak buckets for the reference waveform. */
export function computePeaks(channels: Float32Array[], buckets: number): number[] {
  const count = Math.max(1, Math.floor(buckets));
  const peaks = new Array<number>(count).fill(0);
  const length = channels[0]?.length ?? 0;
  if (length === 0 || channels.length === 0) return peaks;
  const step = length / count;
  for (const data of channels.slice(0, 2)) {
    // shortcut: fixed peak buckets (700 by default); use min/max envelope tiling if long tracks look coarse.
    for (let bucket = 0; bucket < count; bucket++) {
      const start = Math.floor(bucket * step);
      const end = Math.min(length, Math.max(start + 1, Math.floor((bucket + 1) * step)));
      let peak = peaks[bucket]!;
      for (let i = start; i < end; i++) {
        const value = Math.abs(data[i]!);
        if (value > peak) peak = value;
      }
      peaks[bucket] = peak;
    }
  }
  return peaks;
}

export async function decodeReferencePeaks(
  file: Blob,
  buckets = 700,
  signal?: AbortSignal,
): Promise<{ duration: number; peaks: number[] }> {
  const bytes = await file.arrayBuffer();
  if (signal?.aborted) throw new Error('Waveform cancelled');
  const buffer = await offlineContext().decodeAudioData(bytes);
  if (signal?.aborted) throw new Error('Waveform cancelled');
  const channels: Float32Array[] = [];
  for (let c = 0; c < Math.min(2, buffer.numberOfChannels); c++) {
    channels.push(buffer.getChannelData(c));
  }
  return { duration: buffer.duration, peaks: computePeaks(channels, buckets) };
}

/** Decodes rendered cue audio once to get its duration for timeline block width. */
export async function decodeBase64Duration(base64: string): Promise<number> {
  const bytes = base64ToBytes(base64);
  const data = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const buffer = await offlineContext().decodeAudioData(data);
  return buffer.duration;
}
