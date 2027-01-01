import type { CueAudio, Project } from '../../web/src/lib/types';
import type { CloudApi } from './cloudApi';
import { clipHash, songDigest, toCloudSong, type CloudSong } from './songPayload';
import type { SyncStore } from './syncStore';

/** A song for Studio's `loadProject`. */
export type Loaded = { project: Project; audio: Record<string, CueAudio> };

const hashes = new WeakMap<CueAudio, Promise<string | undefined>>();

/** Autosave runs often, so each recording is fingerprinted once. */
export function hashOf(audio: CueAudio) {
  const hash = hashes.get(audio) ?? clipHash(audio.base64);
  hashes.set(audio, hash);
  return hash;
}

export async function withDigest(local: CloudSong) {
  return { local, digest: await songDigest(local) };
}

/** Turns the song that is open in Studio into the version to sync. */
export async function describe({ project, audio }: Loaded) {
  const clips = await Promise.all(
    Object.entries(audio).map(async ([key, item]) => [key, await hashOf(item)] as const),
  );
  return withDigest(toCloudSong(project.song, Object.fromEntries(clips)));
}

/** Turns a synced version back into a song, downloading only what is missing. */
export async function restore(
  { api, store }: { api: Pick<CloudApi, 'clip'>; store: Pick<SyncStore, 'audio'> },
  { project, localId }: { project: string; localId: string },
  { song, clips }: CloudSong,
  updatedAt = new Date().toISOString(),
): Promise<Loaded> {
  const audio = Object.fromEntries(
    await Promise.all(
      Object.entries(clips).map(async ([key, hash]) => {
        const cached = await store.audio(key);
        if (cached && (await hashOf(cached)) === hash) return [key, cached] as const;
        const { base64 } = await api.clip(project, hash);
        return [key, { mimeType: 'audio/mpeg', base64 }] as const;
      }),
    ),
  );
  const types = Object.entries(audio).map(([key, { mimeType }]) => [key, { mimeType }]);
  return {
    project: {
      format: 1,
      id: localId,
      updatedAt,
      song: structuredClone(song),
      audio: Object.fromEntries(types) as Project['audio'],
    },
    audio,
  };
}
