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
export type CloudProject = { id: string; localId: string; title: string; updatedAt: string };

const REASONS: Record<string, Failure> = {
  UNAUTHORIZED: 'signed-out',
  ACCOUNT_CHANGED: 'signed-out',
  PROJECT_NOT_FOUND: 'removed',
  OUTDATED: 'outdated',
};

/** Requests to the account service on behalf of one account. */
export function cloudApi(account: string, send: typeof fetch = (...args) => fetch(...args)) {
  async function call<T>(path: string, body?: object): Promise<T> {
    let response: Response;
    let data: { code?: string; head?: string; missing?: string[] };
    try {
      response = await send(`/account/projects${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', 'X-ClickCue-Account': account },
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
    // Only the project service names a reason. Anything else is an outage.
    const code = response.status < 500 && response.status !== 429 ? data?.code : undefined;
    throw new SyncError(code ? (REASONS[code] ?? 'rejected') : 'waiting', code, data);
  }

  return {
    list: () => call<CloudProject[]>(''),
    create: (localId: string) => call<{ id: string }>('', { localId }),
    project: (id: string) => call<{ head: string; schema: number }>(`/${id}`),
    remove: (id: string) => call<unknown>(`/${id}/delete`, {}),
    revision: (id: string, revision: string) => call<CloudRevision>(`/${id}/revisions/${revision}`),
    save: (id: string, attempt: Attempt) => call<{ head: string }>(`/${id}/revisions`, attempt),
    clip: (id: string, hash: string) => call<{ base64: string }>(`/${id}/clips/${hash}`),
    saveClip: (id: string, base64: string) => call<unknown>(`/${id}/clips`, { base64 }),
  };
}

export type CloudApi = ReturnType<typeof cloudApi>;
