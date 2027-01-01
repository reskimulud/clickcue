import { SyncError } from './cloudApi';
import { validateCueKeys } from './cueRenders';
import { runLimited } from './decodeQueue';
import { clipHash, type CloudSong } from './songPayload';
import type { Loaded } from './songSync';
import type { CueAudio } from './types';

export async function restoreSong(
  localId: string,
  cachedAudio: (key: string) => Promise<CueAudio | undefined>,
  fetchClip: (hash: string) => Promise<{ base64: string }>,
  content: CloudSong,
  time: string,
  signal: AbortSignal,
): Promise<Loaded> {
  const audio: Record<string, CueAudio> = Object.create(null);
  const downloads = new Map<string, Promise<CueAudio>>();
  await runLimited(Object.entries(content.clips), 4, signal, async ([key, hash]) => {
    const cached = await cachedAudio(key);
    if (cached && (await clipHash(cached.base64)) === hash) {
      audio[key] = cached;
      return;
    }
    const clip =
      downloads.get(hash) ??
      fetchClip(hash).then(({ base64 }) => ({ base64, mimeType: 'audio/mpeg' }));
    downloads.set(hash, clip);
    audio[key] = await clip;
  });
  signal.throwIfAborted();
  const projectData = await validateCueKeys({
    id: localId,
    updatedAt: time,
    format: 1,
    song: structuredClone(content.song),
    audio: Object.fromEntries(
      Object.entries(audio).map(([key, item]) => [key, { mimeType: item.mimeType }]),
    ),
  });
  if (projectData.song.cues.some((cue, i) => !cue.audioKey && 'audioKey' in content.song.cues[i]))
    throw new SyncError('rejected');
  return { project: projectData, audio };
}
