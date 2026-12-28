import { idbGet, idbSet } from '../../web/src/lib/storage';
import type { CueAudio, Project } from '../../web/src/lib/types';
import type { Loaded } from './songContent';

/** Cue audio that Studio already has on this device. */
export const cachedAudio = (key: string) => idbGet<CueAudio>('tts', key);

/** The song that Studio opens on this device. */
export async function savedSong(): Promise<Loaded | undefined> {
  const project = await idbGet<Project>('kv', 'current');
  if (!project) return;
  const audio: Record<string, CueAudio> = {};
  for (const key of Object.keys(project.audio)) {
    const item = await cachedAudio(key);
    if (item) audio[key] = item;
  }
  return { project, audio };
}

/** Makes Studio open this song next. Its audio goes first, so it is never half there. */
export async function saveSong({ project, audio }: Loaded) {
  for (const [key, item] of Object.entries(audio)) await idbSet('tts', key, item);
  await idbSet('kv', 'current', project);
}
