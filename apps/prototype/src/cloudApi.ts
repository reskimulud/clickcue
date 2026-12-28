import type { CloudSong } from './songPayload';

/**
 * `waiting` is worth another try. The other reasons stay until the musician
 * acts, and none of them affects the song on the device.
 */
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

export type CloudRevision = { schema: number; createdAt: string; content: CloudSong };
export type Attempt = {
  id: string;
  parent: string;
  schema: number;
  song: CloudSong['song'];
  clips: CloudSong['clips'];
  /** The musician chose this version over the current one. */
  resolved?: boolean;
};
/** A link as its owner sees it later. The code is shown only once. */
export type CloudShare = { id: string; createdAt: string; expiresAt: string };
export type CloudProject = { id: string; localId: string; title: string; updatedAt: string };

const REASONS: Record<string, Failure> = {
  UNAUTHORIZED: 'signed-out',
  ACCOUNT_CHANGED: 'signed-out',
  PROJECT_NOT_FOUND: 'removed',
  SHARE_NOT_FOUND: 'removed',
  OUTDATED: 'outdated',
};

export type Send = typeof fetch;
export const browserFetch: Send = (...args) => fetch(...args);

export function client(root: string, identity: Record<string, string>, send: Send) {
  return async function call<T>(path: string, body?: object): Promise<T> {
    let response: Response;
    let data: { code?: string; error?: unknown; head?: string; missing?: string[] };
    try {
      response = await send(`/account${root}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', ...identity },
        body: body && JSON.stringify(body),
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(30_000),
      });
      // A venue's Wi-Fi sign-in page can answer 200 with something else.
      data = (await response.json()) as typeof data;
    } catch {
      throw new SyncError('waiting');
    }
    if (response.ok) return data as T;
    if (response.status === 401) throw new SyncError('signed-out');
    // Only our own endpoints name a reason, and sign-in for assistants names this
    // one. Anything else is an outage.
    const named = data?.error === 'invalid_signature' ? 'INVALID_REQUEST' : data?.code;
    const code = response.status < 500 && response.status !== 429 ? named : undefined;
    throw new SyncError(code ? (REASONS[code] ?? 'rejected') : 'waiting', code, data);
  };
}

/** Requests to the account service on behalf of one account. */
export function cloudApi(account: string, send = browserFetch) {
  const call = client('/projects', { 'X-ClickCue-Account': account }, send);
  return {
    list: () => call<CloudProject[]>(''),
    create: (localId: string) => call<{ id: string }>('', { localId }),
    project: (id: string) => call<{ head: string; schema: number }>(`/${id}`),
    remove: (id: string) => call<unknown>(`/${id}/delete`, {}),
    revision: (id: string, revision: string) => call<CloudRevision>(`/${id}/revisions/${revision}`),
    save: (id: string, attempt: Attempt) => call<{ head: string }>(`/${id}/revisions`, attempt),
    clip: (id: string, hash: string) => call<{ base64: string }>(`/${id}/clips/${hash}`),
    saveClip: (id: string, base64: string) => call<unknown>(`/${id}/clips`, { base64 }),
    shares: (id: string) => call<CloudShare[]>(`/${id}/shares`),
    share: (id: string, revision: string, days: number) =>
      call<CloudShare & { code: string }>(`/${id}/shares`, { revision, days }),
    revoke: (id: string, share: string) => call<unknown>(`/${id}/shares/${share}/delete`, {}),
  };
}

export type CloudApi = ReturnType<typeof cloudApi>;

/** Requests for a shared version. They need its link and no account. */
export function sharedApi(code: string, send = browserFetch) {
  const call = client('/shared', { 'X-ClickCue-Share': code }, send);
  return {
    song: () => call<Omit<CloudRevision, 'createdAt'> & { expiresAt: string }>(''),
    clip: (_project: string, hash: string) => call<{ base64: string }>(`/clips/${hash}`),
  };
}

export type SharedApi = ReturnType<typeof sharedApi>;
