import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, connections, disconnect, errorKey, loadRequest } from '../src/lib/assistants';

const signal = new AbortController().signal;
const client = 'https://assistant.example.test/app';
const redirect = 'https://assistant.example.test/return';
const query = new URLSearchParams({
  client_id: client,
  redirect_uri: redirect,
  sig: 'fixture',
  scope: 'songs:read',
}).toString();
const app = { client, name: 'Assistant', drafts: true, speech: true };
const user = { id: 'owner', email: 'artist@example.test' };
const choice = { songs: ['one'], drafts: true, speech: true };

test('check the return origin before lookup and the verified app before loading songs', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ ...app, client: redirect }),
  );
  for (const invalid of [
    '',
    query + '&client_id=x',
    query.replace('return', 'return%23bad'),
    query.replace('https', 'http'),
    query.replace('assistant', 'other'),
  ]) {
    await assert.rejects(loadRequest(invalid, signal));
  }
  assert.equal(fetch.mock.callCount(), 0);
  await assert.rejects(loadRequest(query, signal));
  assert.equal(fetch.mock.callCount(), 1);
});

test('request only the permitted scopes, check the redirect and save before returning a code', async (t) => {
  const url = redirect + '?code=fixture';
  const state = { url };
  const fetch = t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path.endsWith('/request')) return Response.json(app);
    if (path.endsWith('/get-session')) return Response.json({ user });
    if (path.endsWith('/projects'))
      return Response.json([
        { id: 'one', head: 'v1' },
        { id: 'two', head: '' },
      ]);
    if (path.endsWith('/consent')) return Response.json(state);
    return Response.json({ id: 'saved' });
  });
  const request = await loadRequest(query, signal);
  assert.deepEqual(
    request.songs.map((song) => song.id),
    ['one'],
  );
  assert.equal(request.app.drafts, false);
  assert.equal(request.app.speech, false);
  await assert.rejects(answer(request, { ...choice, songs: [] }, signal));
  for (const invalid of [
    'http://other.test/return?code=x',
    client + '?code=x',
    redirect + '?error=access_denied',
    redirect,
  ]) {
    state.url = invalid;
    await assert.rejects(answer(request, choice, signal));
  }
  assert.equal(fetch.mock.calls.filter((c) => c.arguments[0] === '/account/assistants').length, 0);
  state.url = url;
  assert.equal(await answer(request, choice, signal), url);
  const [consent, save] = fetch.mock.calls.slice(-2).map((c) => c.arguments[1]!);
  assert.deepEqual(JSON.parse(String(consent.body)), {
    accept: true,
    scope: 'songs:read',
    oauth_query: query,
  });
  assert.deepEqual(JSON.parse(String(save.body)), {
    client,
    songs: ['one'],
    drafts: false,
    speech: false,
  });
  assert.equal(new Headers(save.headers).get('x-clickcue-account'), user.id);
  state.url = redirect + '?error=access_denied';
  assert.equal(await answer(request, null, signal), state.url);
  assert.deepEqual(JSON.parse(String(fetch.mock.calls.at(-1)!.arguments[1]!.body)), {
    accept: false,
    oauth_query: query,
  });
});

test('disconnect targets the current account and needs explicit confirmation', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json([app]));
  assert.deepEqual(await connections(user.id, signal), [app]);
  await assert.rejects(disconnect(user.id, '../other', signal));
  assert.equal(fetch.mock.callCount(), 1);
  await assert.rejects(disconnect(user.id, 'grant', signal));
  fetch.mock.mockImplementationOnce(async () => Response.json({ success: true }));
  await disconnect(user.id, 'grant', signal);
  const [path, init] = fetch.mock.calls.at(-1)!.arguments;
  assert.equal(path, '/account/assistants/grant/delete');
  assert.equal(new Headers(init?.headers).get('x-clickcue-account'), user.id);
  assert.equal(init?.cache, 'no-store');
  for (const [status, expected] of [
    [409, 'account.changed'],
    [422, 'assistant.invalid'],
    [503, 'assistant.unavailable'],
  ] as const) {
    fetch.mock.mockImplementationOnce(async () => new Response(null, { status }));
    await assert.rejects(connections(user.id, signal), (error) => errorKey(error) === expected);
  }
});

test('loopback authorization identifies the HTTPS client and binds the final callback to its port and path', async (t) => {
  const params = new URLSearchParams(query);
  const callback = 'http://127.0.0.1:49152/callback';
  params.set('redirect_uri', callback);
  params.set('code_challenge_method', 'S256');
  params.set('code_challenge', 'a'.repeat(43));
  let url = callback + '?code=fixture';
  const fetch = t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    switch (String(input)) {
      case '/account/assistants/request':
        return Response.json(app);
      case '/account/get-session':
        return Response.json({ user });
      case '/account/projects':
        return Response.json([{ id: 'one', head: 'v1' }]);
      case '/account/oauth2/consent':
        return Response.json({ url });
      default:
        throw new Error('No grant expected');
    }
  });
  const request = await loadRequest(params.toString(), signal);
  assert.equal(request.clientHost, 'assistant.example.test');
  assert.equal(request.callback.href, callback);
  for (const target of [
    'http://127.0.0.1:49153/callback',
    callback + '/other',
    'http://[::1]:49152/callback',
    'http://user@127.0.0.1:49152/callback',
  ]) {
    url = target + '?code=fixture';
    await assert.rejects(
      answer(request, choice, signal),
      (error) => errorKey(error) === 'assistant.invalid',
    );
  }
  assert.ok(!fetch.mock.calls.some((c) => c.arguments[0] === '/account/assistants'));
  url = callback + '?error=access_denied';
  assert.equal(await answer(request, null, signal), url);
});
