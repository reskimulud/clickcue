import { hashPattern, revisionPattern } from '../../../api/src/contracts/song';
import { stagingWeb } from '../../../api/src/contracts/staging';
import { clipHash, SONG_SCHEMA, toCloudSong, type CloudSong } from './songPayload';

function siteOrigin() {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL?.trim() || '').origin;
  } catch {
    return;
  }
}

export function cloudHost(site: Pick<Location, 'hostname' | 'origin'>) {
  if (['localhost', '127.0.0.1'].includes(site.hostname)) return true;
  if (process.env.CLICKCUE_PREVIEW === 'on')
    return process.env.CLICKCUE_STAGING === 'on' && site.origin === stagingWeb;
  return site.origin === siteOrigin();
}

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
export type CloudShare = { id: string; createdAt: string; expiresAt: string };
export type SharedVersion = { schema: number; expiresAt: string; content: CloudSong };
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
  if (data.code === 'PROJECT_NOT_FOUND' || data.code === 'SHARE_NOT_FOUND')
    return new SyncError('removed', data.code);
  if (data.code === 'OUTDATED') return new SyncError('outdated', data.code);
  return new SyncError('rejected', data.code, { head: data.head, missing: data.missing });
}

function request(
  send: typeof fetch,
  session: AbortSignal | undefined,
  identity: { account: string } | { code: string },
) {
  const shared = 'code' in identity;
  const root = shared ? '/account/shared' : '/account/projects';
  async function call<T>(suffix: string, body?: object): Promise<T> {
    try {
      const timeout = AbortSignal.timeout(30_000);
      const response = await send(root + suffix, {
        method: body ? 'POST' : 'GET',
        headers: shared
          ? { 'X-ClickCue-Share': identity.code }
          : { 'Content-Type': 'application/json', 'X-ClickCue-Account': identity.account },
        body: body && JSON.stringify(body),
        // Vercel authenticates the web request. The staging proxy removes cookies on shared reads.
        credentials: shared && process.env.CLICKCUE_STAGING !== 'on' ? 'omit' : 'same-origin',
        ...(shared && { referrerPolicy: 'no-referrer' as const }),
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

  return call;
}

async function readClip(call: ReturnType<typeof request>, prefix: string, hash: string) {
  if (!hashPattern.test(hash)) throw new SyncError('rejected');
  const { base64 } = await call<{ base64: string }>(prefix + '/clips/' + hash);
  if ((await clipHash(base64)) !== hash) throw new SyncError('waiting');
  return { base64 };
}

const codePattern = /^[A-Za-z0-9_-]{32}$/;

export function sharedApi(code: string, session: AbortSignal, send: typeof fetch = fetch) {
  const call = request(send, session, { code });
  return {
    async song() {
      if (!codePattern.test(code)) throw new SyncError('removed');
      const row = await call<SharedVersion>('');
      if (row.schema !== SONG_SCHEMA) throw new SyncError('outdated');
      return {
        expiresAt: row.expiresAt,
        content: toCloudSong(row.content.song, row.content.clips),
      };
    },
    clip: (hash: string) => readClip(call, '', hash),
  };
}

export function cloudApi(account: string, send: typeof fetch = fetch, session?: AbortSignal) {
  const call = request(send, session, { account });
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
    clip: (id: string, hash: string) => readClip(call, path(id), hash),
    shares: (id: string) => call<CloudShare[]>(path(id) + '/shares'),
    async share(id: string, revision: string, days: number) {
      const result = await call<CloudShare & { code: string }>(path(id) + '/shares', {
        revision,
        days,
      });
      if (!codePattern.test(result.code)) throw new SyncError('waiting');
      return result;
    },
    async revoke(id: string, share: string) {
      const result = await call<{ success: true }>(
        path(id) + '/shares' + path(share) + '/delete',
        {},
      );
      if (!result?.success) throw new SyncError('waiting');
    },
  };
}

export type CloudApi = ReturnType<typeof cloudApi>;

export type WaitingDraft = {
  id: string;
  version: string;
  name: string;
  client: string;
  createdAt: string;
  speech?: string[];
  changes: import('../../../api/src/contracts/draft').Change[];
};

export function draftApi(account: string, signal: AbortSignal) {
  const call = request(fetch, signal, { account });
  return {
    list: (id: string) => call<WaitingDraft[]>(path(id) + '/drafts'),
    speech(id: string, digest: string, offset: number) {
      if (!hashPattern.test(digest)) throw new SyncError('rejected');
      return call<{ clips: { key: string; hash: string; base64: string }[] }>(
        path(id) + '/drafts/' + digest + '/speech/' + offset,
      );
    },
    async answer(id: string, digest: string) {
      if (!hashPattern.test(digest)) throw new SyncError('rejected');
      const result = await call<{ success: true }>(path(id) + '/drafts/' + digest + '/answer', {});
      if (result?.success !== true) throw new SyncError('waiting');
    },
  };
}
