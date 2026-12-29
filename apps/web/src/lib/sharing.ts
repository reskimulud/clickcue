import { sharedApi, SyncError } from './cloudApi';
import { restoreSong } from './restoreSong';
import { songDigest, type CloudSong } from './songPayload';
import { idbGet, SAVE_KEY, saveForRedirect } from './storage';
import { newId, type CueAudio, type Project } from './types';
import type { Loaded } from './songSync';

export const shareDays = [7, 30, 90] as const;
export const shareLink = (origin: string, code: string) => origin + '/shared#' + code;

export async function readLocal() {
  if (typeof indexedDB === 'undefined') throw new Error('Storage unavailable');
  const current = await idbGet<Project>('kv', SAVE_KEY);
  if (
    current !== undefined &&
    (current?.format !== 1 || typeof current.song?.title !== 'string' || !current.audio)
  )
    throw new Error('Unknown saved project');
  return { current };
}

const cachedAudio = (key: string) => idbGet<CueAudio>('tts', key);
export async function backupLocal() {
  const { current } = await readLocal();
  if (!current) return;
  const audio: Record<string, CueAudio> = Object.create(null);
  for (const key of Object.keys(current.audio)) {
    const clip = await cachedAudio(key);
    if (clip) audio[key] = clip;
  }
  return { project: current, audio };
}

export function saveCopy(
  { project, audio }: Loaded,
  current: Project | undefined,
  signal: AbortSignal,
) {
  return saveForRedirect(SAVE_KEY, project, audio, { current, signal });
}

export async function copyShared(
  api: ReturnType<typeof sharedApi>,
  content: CloudSong,
  signal: AbortSignal,
  canReadCache: boolean,
) {
  const cached = async (key: string) =>
    canReadCache ? cachedAudio(key).catch(() => undefined) : undefined;
  const copy = await restoreSong(
    newId(),
    cached,
    api.clip,
    content,
    new Date().toISOString(),
    signal,
  );
  // Cached clips cannot prove a link is still active. Check again after the last download.
  const latest = await api.song();
  if ((await songDigest(content)) !== (await songDigest(latest.content)))
    throw new SyncError('removed');
  signal.throwIfAborted();
  return copy;
}
