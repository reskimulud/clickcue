import type { Attempt } from './cloudApi';
import type { CloudSong } from './songPayload';
import { idbGet } from './storage';
import type { CueAudio } from './types';

export type SyncRecord = {
  account: string;
  localId: string;
  link: string;
  project: string;
  local: CloudSong;
  digest: string;
  base: string;
  sent: string;
  attempt?: Attempt & { digest: string };
  unknownBase?: boolean;
  conflict?: string;
  removed?: boolean;
};

export type SyncStore = {
  last(): Promise<string | undefined>;
  remember(account: string): Promise<void>;
  list(account: string): Promise<SyncRecord[]>;
  add(record: SyncRecord): Promise<void>;
  change(record: SyncRecord, patch: Partial<SyncRecord>): Promise<SyncRecord>;
  remove(record: SyncRecord): Promise<void>;
  clear(account: string): Promise<void>;
  audio(key: string): Promise<CueAudio | undefined>;
};

// The local editor stays on clickcue v1, including after a rollback.
async function songs<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('clickcue-sync', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('songs');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('songs', mode);
      const request = work(tx.objectStore('songs'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? new Error('Sync link changed'));
    });
  } finally {
    db.close();
  }
}

const range = (account: string) => IDBKeyRange.bound([account], [account, []]);

// Read and patch in one transaction. A late network response cannot replace
// newer local edits, revive a stopped link or recreate a deleted account.
async function modify(record: SyncRecord, patch?: Partial<SyncRecord>) {
  const key = [record.account, record.localId];
  const current = await songs('readwrite', (store) => {
    const read: IDBRequest<SyncRecord | undefined> = store.get(key);
    read.onsuccess = () => {
      const saved = read.result;
      if (
        !saved ||
        saved.link !== record.link ||
        saved.base !== record.base ||
        saved.attempt?.id !== record.attempt?.id ||
        saved.digest !== record.digest
      ) {
        store.transaction.abort();
        return;
      }
      if (patch) store.put({ ...saved, ...patch }, key);
      else store.delete(key);
    };
    return read;
  });
  return { ...current!, ...patch };
}

export const browserStore: SyncStore = {
  last: () => songs('readonly', (store) => store.get('last')),
  async remember(account) {
    if (account) await songs('readwrite', (store) => store.put(account, 'last'));
    else await songs('readwrite', (store) => store.delete('last'));
  },
  list: (account) => songs('readonly', (store) => store.getAll(range(account))),
  async add(record) {
    await songs('readwrite', (store) => store.add(record, [record.account, record.localId]));
  },
  change: modify,
  async remove(record) {
    await modify(record);
  },
  clear: (account) => songs('readwrite', (store) => store.delete(range(account))),
  audio: (key) => idbGet<CueAudio>('tts', key),
};
