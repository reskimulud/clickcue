import {
  assistantClient,
  assistantRedirect,
  assistantReturn,
} from '../../../api/src/contracts/assistant-redirect';
import { accountRequest, readAccount } from './accounts';
import { cloudApi } from './cloudApi';

export { speechLimit } from '../../../api/src/contracts/speech';

type App = { client: string; name: string; drafts: boolean; speech: boolean };
export type Connection = App & {
  id: string;
  songs: string[];
  characters: number;
  expiresAt: string;
};
type Choice = Pick<App, 'drafts' | 'speech'> & { songs: string[] };

export class AssistantError extends Error {
  constructor(readonly key: string) {
    super(key);
  }
}

export function errorKey(error: unknown) {
  return error instanceof AssistantError ? error.key : 'assistant.unavailable';
}

async function call(path: string, signal: AbortSignal, body?: object, owner?: string) {
  const response = await accountRequest(path, signal, body, owner);
  if (response.status === 409 || response.status === 401)
    throw new AssistantError('account.changed');
  if ([400, 404, 422].includes(response.status)) throw new AssistantError('assistant.invalid');
  if (!response.ok) throw new AssistantError('assistant.unavailable');
  return response.json();
}

export async function loadRequest(query: string, signal: AbortSignal) {
  const params = new URLSearchParams(query);
  const redirect = assistantRedirect(params);
  if (!params.get('sig') || !redirect) throw new AssistantError('assistant.invalid');
  const { clientId: client, clientHost, callback } = redirect;
  const app: App = await call('assistants/request', signal, { oauth_query: query });
  if (app?.client !== client || typeof app.name !== 'string')
    throw new AssistantError('assistant.invalid');
  const user = await readAccount(signal);
  const songs = user ? await cloudApi(user.id, fetch, signal).list() : [];
  const drafts = app.drafts === true && !!params.get('scope')?.split(' ').includes('drafts:write');
  return {
    query,
    callback,
    clientHost,
    app: { client, name: app.name, drafts, speech: drafts && app.speech === true },
    user,
    songs,
  };
}
export type ConsentRequest = Awaited<ReturnType<typeof loadRequest>>;

export async function answer(request: ConsentRequest, choice: Choice | null, signal: AbortSignal) {
  const { user, app, query, callback } = request;
  if (!user) throw new AssistantError('account.expired');
  const drafts = !!choice?.drafts && app.drafts;
  const speech = drafts && app.speech && !!choice?.speech;
  if (choice && !choice.songs.length) throw new AssistantError('assistant.choose');
  const result = await call(
    'oauth2/consent',
    signal,
    {
      oauth_query: query,
      accept: !!choice,
      ...(choice && { scope: drafts ? 'songs:read drafts:write' : 'songs:read' }),
    },
    user.id,
  );
  const target = typeof result?.url === 'string' && assistantReturn(callback, result.url);
  if (
    !target ||
    (choice
      ? !target.searchParams.get('code') || target.searchParams.has('error')
      : target.searchParams.get('error') !== 'access_denied' || target.searchParams.has('code'))
  )
    throw new AssistantError('assistant.invalid');
  // Release the code only after the owner’s latest selection is stored.
  if (choice) {
    const saved = await call(
      'assistants',
      signal,
      { client: app.client, songs: choice.songs, drafts, speech },
      user.id,
    );
    if (!saved?.id) throw new AssistantError('assistant.unavailable');
  }
  return target.href;
}

export async function connections(owner: string, signal: AbortSignal): Promise<Connection[]> {
  const rows = await call('assistants', signal, undefined, owner);
  if (!Array.isArray(rows)) throw new AssistantError('assistant.unavailable');
  for (const row of rows)
    if (typeof row?.client !== 'string' || !assistantClient(row.client))
      throw new AssistantError('assistant.invalid');
  return rows;
}

export async function disconnect(owner: string, id: string, signal: AbortSignal) {
  if (!/^[\w-]+$/.test(id)) throw new AssistantError('assistant.invalid');
  const result = await call('assistants/' + id + '/delete', signal, {}, owner);
  if (result?.success !== true) throw new AssistantError('assistant.unavailable');
}
