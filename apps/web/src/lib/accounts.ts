export type Identity = { id: string; email: string };
export type AccountAction = 'sign-out' | 'revoke-other-sessions' | 'delete-user';

export async function accountRequest(
  path: string,
  signal: AbortSignal,
  body?: object,
  owner?: string,
) {
  return fetch('/account/' + path, {
    method: body ? 'POST' : 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(owner && { 'X-ClickCue-Account': owner }),
    },
    body: body && JSON.stringify(body),
  });
}

export async function readAccount(signal: AbortSignal): Promise<Identity | null> {
  const result = await accountRequest('get-session', signal);
  if (!result.ok) throw new Error('Session unavailable');
  const data = await result.json();
  if (data === null) return null;
  const user = data?.user;
  if (typeof user?.id !== 'string' || !user.id || typeof user.email !== 'string' || !user.email)
    throw new Error('Invalid session');
  return { id: user.id, email: user.email };
}

export async function googleUrl(signal: AbortSignal, query?: string) {
  const result = query
    ? await accountRequest('assistants/sign-in', signal, { oauth_query: query })
    : await accountRequest('sign-in/social', signal, {
        provider: 'google',
        callbackURL: '/studio',
      });
  if (!result.ok) throw new Error('Sign-in unavailable');
  const url = new URL((await result.json()).url);
  if (url.origin !== 'https://accounts.google.com' || url.username || url.password)
    throw new Error('Unexpected provider');
  return url.href;
}

export async function changeAccount(action: AccountAction, owner: string, signal: AbortSignal) {
  const result = await accountRequest(action, signal, {}, owner);
  if (result.status === 401) return 'expired';
  if (result.status === 409) return 'changed';
  if (
    action === 'delete-user' &&
    result.status === 400 &&
    (await result.json()).code === 'SESSION_EXPIRED'
  )
    return 'recent';
  if (!result.ok) throw new Error('Account unavailable');
  const body = await result.json();
  if ((action === 'revoke-other-sessions' ? body?.status : body?.success) !== true)
    throw new Error('Unconfirmed operation');
  return 'done';
}
