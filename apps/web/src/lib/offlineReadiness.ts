import { idbGet } from './storage';
import { cleanProject } from './mcue';
import type { CueAudio, Project } from './types';

export type OfflineStatus = 'checking' | 'unknown' | 'unsupported' | 'missing' | 'failed' | 'ready';
export interface OfflineReport {
  shell: OfflineStatus;
  saved: OfflineStatus;
  clips: OfflineStatus;
}

export function shellStatus(prepare: boolean, signal: AbortSignal): Promise<OfflineStatus> {
  if (!('serviceWorker' in navigator) || !('caches' in window))
    return Promise.resolve('unsupported');
  const worker = navigator.serviceWorker.controller;
  if (!worker || worker.state !== 'activated' || new URL(worker.scriptURL).pathname !== '/sw.js')
    return Promise.resolve('unknown');
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const cancel = () => finish('unknown');
    const timer = setTimeout(cancel, prepare ? 30000 : 4000);
    function finish(status: OfflineStatus) {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      channel.port1.close();
      resolve(status);
    }
    if (signal.aborted) return cancel();
    signal.addEventListener('abort', cancel, { once: true });
    channel.port1.onmessage = ({ data }) =>
      finish(data === 'ready' || data === 'missing' || data === 'failed' ? data : 'unknown');
    try {
      worker.postMessage(prepare ? 'prepare-studio' : 'check-studio', [channel.port2]);
    } catch {
      finish('failed');
    }
  });
}

export function sameSong(saved: Project | undefined, current: Project) {
  return (
    saved?.format === 1 &&
    saved.id === current.id &&
    JSON.stringify(saved.song) === JSON.stringify(current.song) &&
    JSON.stringify(saved.audio) === JSON.stringify(current.audio)
  );
}

export async function savedStatus(
  project: Project,
  audio: Record<string, CueAudio>,
  signal: AbortSignal,
): Promise<Pick<OfflineReport, 'saved' | 'clips'>> {
  if (typeof indexedDB === 'undefined') return { saved: 'unsupported', clips: 'unsupported' };
  const current = cleanProject(project, audio);
  let saved: OfflineStatus = 'unknown';
  try {
    saved = sameSong(await idbGet<Project>('kv', 'current'), current) ? 'ready' : 'missing';
    for (const key of Object.keys(current.audio)) {
      if (signal.aborted) return { saved, clips: 'unknown' };
      const clip = await idbGet<CueAudio>('tts', key);
      if (
        !clip?.base64 ||
        clip.base64 !== audio[key]?.base64 ||
        clip.mimeType !== audio[key]?.mimeType
      )
        return { saved, clips: 'missing' };
    }
    return { saved, clips: 'ready' };
  } catch {
    return { saved: saved === 'unknown' ? 'failed' : saved, clips: 'failed' };
  }
}
