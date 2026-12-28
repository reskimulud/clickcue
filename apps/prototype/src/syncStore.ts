import { idbGet } from '../../web/src/lib/storage';
import type { CueAudio } from '../../web/src/lib/types';
import type { Attempt } from './cloudApi';
import type { CloudSong } from './songPayload';

/** What one device knows about one synced song of one account. */
export type SyncRecord = {
  account: string;
  localId: string;
  /** The cloud project. Empty until the first request succeeds. */
  project: string;
  /** The latest version on this device, sent or not. */
  local: CloudSong;
  digest: string;
  /** The cloud version it was edited from, and that version's digest. */
  base: string;
  sent: string;
  /** Sent without a known outcome. Repeating it unchanged is safe. */
  attempt?: Attempt & { digest: string };
  /** The cloud version this one conflicts with. */
  theirs?: string;
  /** The digest of the version the server keeps for a conflict. */
  aside?: string;
  removed?: boolean;
};

/** Changes for a record without a known origin, and for one without a conflict. */
export const unlinked = { base: '', sent: '', attempt: undefined };
export const settled = { attempt: undefined, theirs: undefined, aside: undefined };

/** Whether this version still has to become the current one in the cloud. */
export const unsent = ({ attempt, digest, sent }: SyncRecord) =>
  Boolean(attempt) || digest !== sent;

/** Whether the cloud has this version, as the current one or as a side of a conflict. */
export const stored = (record: SyncRecord) =>
  !unsent(record) || (!record.attempt && record.digest === record.aside);

export type SyncStore = {
  get(account: string, localId: string): Promise<SyncRecord | undefined>;
  list(account: string): Promise<SyncRecord[]>;
  put(record: SyncRecord): Promise<void>;
  remove(record: SyncRecord): Promise<void>;
  /** Cue audio from Studio's own cache. */
  audio(audioKey: string): Promise<CueAudio | undefined>;
};

const key = (account: string, localId: string) => `${account}:${localId}`;

/**
 * Sync keeps its own database. Adding a store to `clickcue` would raise its
 * version, and an older Studio could then no longer open the song in it.
 */
export function browserStore(): SyncStore {
  async function run<T>(
    mode: IDBTransactionMode,
    use: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('clickcue-sync', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('songs');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
    });
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction('songs', mode);
        const request = use(tx.objectStore('songs'));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = () => reject(tx.error ?? new Error('Failed to use IndexedDB.'));
        tx.onabort = () => reject(tx.error ?? new Error('Failed to use IndexedDB.'));
      });
    } finally {
      db.close();
    }
  }

  return {
    get: (account, localId) =>
      run('readonly', (songs) => songs.get(key(account, localId))) as Promise<
        SyncRecord | undefined
      >,
    list: (account) => {
      const own = IDBKeyRange.bound(key(account, ''), key(account, '\uffff'));
      return run('readonly', (songs) => songs.getAll(own)) as Promise<SyncRecord[]>;
    },
    put: async (record) => {
      await run('readwrite', (songs) => songs.put(record, key(record.account, record.localId)));
    },
    remove: (record) =>
      run('readwrite', (songs) => songs.delete(key(record.account, record.localId))),
    audio: (audioKey) => idbGet<CueAudio>('tts', audioKey),
  };
}
