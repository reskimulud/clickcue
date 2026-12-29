import { hashPattern, revisionPattern } from '../../../api/src/contracts/song';
import { clipHash, SONG_SCHEMA, toCloudSong, type CloudSong } from './songPayload';

export type Failure = 'waiting' | 'signed-out' | 'removed' | 'outdated' | 'rejected';

export class SyncError extends Error {
  constructor(
    readonly reason: Failure,
    readonly code = '',
    readonly details: { head?: string; missing?: string[] } = {},
  ) {
    super(code || reason);
  }
}

export type Attempt = CloudSong & {
  id: string;
  parent: string;
  schema: number;
  resolved?: boolean;
};

export type CloudRevision = { schema: number; createdAt: string; content: CloudSong };
export type CloudProject = {
  id: string;
  localId: string;
  title: string;
  updatedAt: string;
  head: string;
  schema: number;
};
export type History = CloudProject & {
  revisions: { id: string; createdAt: string; conflict: boolean }[];
};

function path(id: string) {
  if (!/^[\w-]{1,128}$/.test(id)) throw new SyncError('rejected');
  return '/' + id;
}

function failure(status: number, data: { code?: string; head?: string; missing?: string[] }) {
  if (data?.code === 'ACCOUNT_CHANGED') return new SyncError('signed-out');
  if (!data?.code || status >= 500 || status === 429) return new SyncError('waiting');
  if (data.code === 'PROJECT_NOT_FOUND') return new SyncError('removed', data.code);
  if (data.code === 'OUTDATED') return new SyncError('outdated', data.code);
  return new SyncError('rejected', data.code, { head: data.head, missing: data.missing });
}

export function cloudApi(account: string, send: typeof fetch = fetch, session?: AbortSignal) {
  async function call<T>(suffix: string, body?: object): Promise<T> {
    try {
      const timeout = AbortSignal.timeout(30_000);
      const response = await send('/account/projects' + suffix, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', 'X-ClickCue-Account': account },
        body: body && JSON.stringify(body),
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: session ? AbortSignal.any([session, timeout]) : timeout,
      });
      if (response.status === 401) throw new SyncError('signed-out');
      const data = await response.json();
      if (!response.ok) throw failure(response.status, data);
      return data;
    } catch (error) {
      if (error instanceof SyncError) throw error;
      throw new SyncError('waiting');
    }
  }

  return {
    list: async () => (await call<CloudProject[]>('')).filter((p) => p.head),
    create: (localId: string) => call<CloudProject>('', { localId }),
    project: (id: string) => call<History>(path(id)),
    async remove(id: string) {
      const result = await call<{ success: true }>(path(id) + '/delete', {});
      if (result?.success !== true) throw new SyncError('waiting');
      return result;
    },
    async save(id: string, attempt: Attempt) {
      const { id: revision, parent, schema, song, clips, resolved } = attempt;
      if (schema !== SONG_SCHEMA) throw new SyncError('outdated');
      if (!revisionPattern.test(revision) || typeof parent !== 'string')
        throw new SyncError('rejected');
      // Never spread a caller's attempt or send its local digest, editor state or audio cache.
      const clean = toCloudSong(song, clips);
      const result = await call<{ head: string }>(path(id) + '/revisions', {
        id: revision,
        parent,
        schema,
        ...clean,
        resolved: resolved === true,
      });
      if (!revisionPattern.test(result?.head)) throw new SyncError('waiting');
      return result;
    },
    async revision(id: string, revision: string): Promise<CloudRevision> {
      const row = await call<CloudRevision>(path(id) + '/revisions' + path(revision));
      if (row.schema !== SONG_SCHEMA) throw new SyncError('outdated');
      return {
        schema: row.schema,
        createdAt: row.createdAt,
        content: toCloudSong(row.content.song, row.content.clips),
      };
    },
    async saveClip(id: string, base64: string) {
      const hash = await clipHash(base64);
      if (!hash) throw new SyncError('rejected', 'INVALID_CLIP');
      const stored = await call<{ hash: string }>(path(id) + '/clips', { base64 });
      if (stored.hash !== hash) throw new SyncError('waiting');
      return stored;
    },
    async clip(id: string, hash: string) {
      if (!hashPattern.test(hash)) throw new SyncError('rejected');
      const { base64 } = await call<{ base64: string }>(path(id) + '/clips/' + hash);
      if ((await clipHash(base64)) !== hash) throw new SyncError('waiting');
      return { base64 };
    },
  };
}

export type CloudApi = ReturnType<typeof cloudApi>;
