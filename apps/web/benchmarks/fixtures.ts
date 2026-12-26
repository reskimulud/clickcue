import type { Project } from '../src/lib/types';

export const scenarios = [
  ...[1, 8, 16, 32].map((count) => ({
    id: 'stereo-' + count,
    count,
    seconds: 10,
    channels: 2,
    rate: 48000,
  })),
  { id: 'mono', count: 8, seconds: 10, channels: 1, rate: 44100 },
  { id: 'stereo-44', count: 8, seconds: 10, channels: 2, rate: 44100 },
  { id: 'long', count: 4, seconds: 60, channels: 2, rate: 48000 },
  { id: 'mixed', count: 8, seconds: 10, channels: 2, rate: 48000 },
  { id: 'limited', count: 8, seconds: 5, channels: 1, rate: 44100 },
  { id: 'overlap', count: 16, seconds: 10, channels: 2, rate: 48000 },
];
type Scenario = (typeof scenarios)[number];

// Runs only in Playwright's disposable origin. Use actual file handles so reload
// exercises Studio's fingerprint checks, bulk restore and waveform path.
export async function seed({ project, scenario }: { project: Project; scenario: Scenario }) {
  const { count, seconds, rate, channels, id } = scenario;
  const cap = id === 'limited' ? 32 : 256;
  const output = new AudioContext();
  const sampleRate = output.sampleRate;
  await output.close();
  const estimate = (count * seconds * channels * 4 * Math.max(sampleRate, rate, 44100)) / 2 ** 20;
  if (count > 32 || estimate > cap) return { estimate, cap, sampleRate, skip: true };
  const root = await navigator.storage.getDirectory();
  const handles: FileSystemFileHandle[] = [];
  for (let i = 0; i < count; i++) {
    const frames = rate * (id === 'mixed' && i % 2 ? seconds / 2 : seconds);
    const bytes = frames * channels * 2;
    const data = new ArrayBuffer(44 + bytes);
    const view = new DataView(data);
    const write = (start: number, text: string) =>
      new Uint8Array(data).set(new TextEncoder().encode(text), start);
    write(0, 'RIFF');
    write(8, 'WAVEfmt ');
    write(36, 'data');
    view.setUint32(4, bytes + 36, true);
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    view.setUint32(40, bytes, true);
    for (let n = i * 100; n < frames; n += rate / 2)
      view.setInt16(44 + n * channels * 2, 1000 + i, true);
    const name = 'reference-' + i + '.wav';
    const hash = await crypto.subtle.digest('SHA-256', data);
    const sha256 = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join(
      '',
    );
    const handle = await root.getFileHandle(name, { create: true });
    const writer = await handle.createWritable();
    await writer.write(data);
    await writer.close();
    handles.push(handle);
    project.song.references.push({ name, size: data.byteLength, sha256, offset: 0, gain: 0.7 });
  }
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('clickcue', 1);
    request.onupgradeneeded = () => {
      for (const name of ['kv', 'handles', 'tts']) request.result.createObjectStore(name);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['kv', 'handles'], 'readwrite');
      tx.objectStore('kv').put(project, 'current');
      project.song.references.forEach((track, i) =>
        tx.objectStore('handles').put(handles[i], track.sha256),
      );
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => reject(tx.error);
    };
  });
  return { estimate, cap, sampleRate, skip: false };
}
