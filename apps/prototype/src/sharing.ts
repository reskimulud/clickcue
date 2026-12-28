import { newId } from '../../web/src/lib/types';
import { SyncError, type CloudApi, type SharedApi } from './cloudApi';
import { restore } from './songContent';
import { SONG_SCHEMA, type CloudSong } from './songPayload';
import type { SongSync } from './songSync';
import type { SyncStore } from './syncStore';

/** The number of days a link can work. A link without an end is easy to forget. */
export const SHARE_DAYS = [7, 30, 90] as const;

/** The code follows `#`, so opening the page sends it neither to a log nor to a chat preview. */
export const shareLink = (origin: string, code: string) => `${origin}/shared#${code}`;

/**
 * Finds the version that a link would open. The preview shows the server's own
 * copy of it, so the owner sees exactly what the link shows.
 */
export async function prepareShare(sync: SongSync, api: CloudApi) {
  const status = await sync.run();
  // A newer version from another device does not matter. This one is stored too.
  if (status !== 'synced' && status !== 'update') return { status };
  const { project, base: revision } = sync.record;
  const [{ content }, shares] = await Promise.all([
    api.revision(project, revision),
    api.shares(project),
  ]);
  return { status, project, revision, content, shares };
}

export async function readShared(api: SharedApi) {
  const shared = await api.song();
  if (shared.schema > SONG_SCHEMA) throw new SyncError('outdated');
  return shared;
}

/**
 * Downloads a shared version as a new song. Its own id keeps it apart from the
 * original, also when the owner opens the link or the copy is synced later.
 */
export function copyShared(api: SharedApi, content: CloudSong, audio: SyncStore['audio']) {
  return restore({ api, store: { audio } }, { project: '', localId: newId() }, content);
}
