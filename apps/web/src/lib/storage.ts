import type { CueAudio, Project } from './types';

export const SAVE_KEY = 'current';
const DB_NAME = 'clickcue';
const DB_VERSION = 1;

export type StoreName = 'kv' | 'tts' | 'handles';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of ['kv', 'tts', 'handles'] as const) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function idbGet<T>(store: StoreName, key: string): Promise<T | undefined> {
  if (typeof indexedDB === 'undefined') return undefined;
  const db = await openDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const request = db.transaction(store, 'readonly').objectStore(store).get(key);
      request.onsuccess = () => resolve(request.result as T | undefined);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function idbSet(store: StoreName, key: string, value: unknown): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function idbDel(store: StoreName, key: IDBValidKey): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export class ProjectChanged extends Error {}

// Commit the song and its referenced cues together before leaving Studio.
// Unlike best-effort background saves, missing IndexedDB must reject this operation.
export async function saveForRedirect(
  key: string,
  project: Project,
  audio: Record<string, CueAudio>,
  expected?: {
    current: Project | undefined;
    signal: AbortSignal;
    draft?: { valid: () => boolean; answer: DraftAnswer };
  },
) {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['kv', 'tts'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      const songs = tx.objectStore('kv');
      function commit() {
        try {
          songs.put(project, key);
          if (expected?.draft) {
            const { answer } = expected.draft;
            songs.put(answer, answerKey(answer));
          }
          const clips = tx.objectStore('tts');
          for (const id of Object.keys(project.audio)) clips.put(audio[id], id);
        } catch (error) {
          tx.abort();
          reject(error);
        }
      }
      if (!expected) return commit();
      // Check the exact autosave shown to the recipient inside the write lock.
      // A second tab may have saved even when the title and ID are unchanged.
      const read = songs.get(key);
      read.onsuccess = () => {
        if (
          expected.signal.aborted ||
          (expected.draft && !expected.draft.valid()) ||
          JSON.stringify(read.result) !== JSON.stringify(expected.current)
        ) {
          tx.abort();
          reject(new ProjectChanged());
          return;
        }
        commit();
      };
    });
  } finally {
    db.close();
  }
}

// The exact receipt travels with the autosave, including across an offline reload.
// Array keys cannot collide with Studio's string keys. Never persist draft text here.
export type DraftAnswer = { owner: string; project: string; digest: string; expires: number };
export const answerKey = (a: DraftAnswer) => ['draft', a.owner, a.project, a.digest];

export async function pendingAnswers(owner: string, clear = false): Promise<DraftAnswer[]> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('kv', clear ? 'readwrite' : 'readonly');
      const store = tx.objectStore('kv');
      const range = IDBKeyRange.bound(['draft', owner], ['draft', owner, []]);
      const read = store.getAll(range);
      if (clear) store.delete(range);
      tx.oncomplete = () => resolve(read.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
