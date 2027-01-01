import type { Attempt } from './cloudApi';
import type { CloudSong } from './songPayload';
import { idbGet, pendingAnswers } from './storage';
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
  archived?: string;
  removed?: boolean;
};

export type SyncStore = {
  last(): Promise<string | undefined>;
  remember(account: string): Promise<void>;
  list(account: string): Promise<SyncRecord[]>;
  add(record: SyncRecord): Promise<void>;
  change(record: SyncRecord, patch: Partial<SyncRecord>): Promise<SyncRecord>;
  adopt(
    previous: SyncRecord | undefined,
    next: SyncRecord,
    valid: () => boolean,
    copy?: SyncRecord,
  ): Promise<void>;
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

export class LinkChanged extends Error {}

export function matches(saved: SyncRecord | undefined, expected: SyncRecord | undefined) {
  if (!saved || !expected) return saved === expected;
  return (
    saved.link === expected.link &&
    saved.project === expected.project &&
    saved.base === expected.base &&
    saved.attempt?.id === expected.attempt?.id &&
    saved.digest === expected.digest &&
    saved.conflict === expected.conflict &&
    saved.removed === expected.removed
  );
}

// A second tab may have edited, stopped sync or switched to another version
// during a download. Compare and write inside the same transaction.
async function modify(record: SyncRecord, patch?: Partial<SyncRecord>) {
  const key = [record.account, record.localId];
  let stale = false;
  const current = await songs('readwrite', (store) => {
    const read: IDBRequest<SyncRecord | undefined> = store.get(key);
    read.onsuccess = () => {
      const saved = read.result;
      if (!matches(saved, record)) {
        stale = true;
        return;
      }
      if (patch) store.put({ ...saved, ...patch }, key);
      else store.delete(key);
    };
    return read;
  });
  if (stale) throw new LinkChanged();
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
  async adopt(previous, next, valid, copy) {
    const key = [next.account, next.localId];
    let accepted = false;
    await songs('readwrite', (store) => {
      const read = store.get(key);
      read.onsuccess = () => {
        if (!valid() || !matches(read.result, previous)) return;
        store.put(next, key);
        if (copy) store.add(copy, [copy.account, copy.localId]);
        store.put(next.account, 'last');
        accepted = true;
      };
      return read;
    });
    if (!accepted) throw new LinkChanged();
  },
  async remove(record) {
    await modify(record);
  },
  async clear(account) {
    await songs('readwrite', (store) => store.delete(range(account)));
    await pendingAnswers(account, true);
  },
  audio: (key) => idbGet<CueAudio>('tts', key),
};
