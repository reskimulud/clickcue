import assert from 'node:assert/strict';
import test from 'node:test';
import { changeAccount, googleUrl, readAccount } from '../src/lib/accounts';

test('read only identity from an uncached session and distinguish absence from failure', async (t) => {
  const signal = new AbortController().signal;
  const user = { id: 'a', email: 'a@example.test' };
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ user, session: { token: 'private' } }),
  );
  assert.deepEqual(await readAccount(signal), user);
  const [path, init] = fetch.mock.calls[0].arguments;
  assert.equal(path, '/account/get-session');
  assert.equal(init?.cache, 'no-store');
  assert.equal(init?.credentials, 'same-origin');
  assert.equal(init?.redirect, 'error');
  fetch.mock.mockImplementationOnce(async () => Response.json(null));
  assert.equal(await readAccount(signal), null);
  for (const response of [Response.json({ user: {} }), new Response('', { status: 503 })]) {
    fetch.mock.mockImplementationOnce(async () => response);
    await assert.rejects(readAccount(signal));
  }
});

test('only a Google HTTPS URL can take the browser away from Studio', async (t) => {
  const signal = new AbortController().signal;
  const url = 'https://accounts.google.com/select';
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ url }));
  assert.equal(await googleUrl(signal), url);
  assert.equal(
    fetch.mock.calls[0].arguments[1]?.body,
    JSON.stringify({ provider: 'google', callbackURL: '/studio' }),
  );
  for (const bad of [
    'https://example.test',
    'http://accounts.google.com',
    'https://client@accounts.google.com',
  ]) {
    fetch.mock.mockImplementationOnce(async () => Response.json({ url: bad }));
    await assert.rejects(googleUrl(signal));
  }
});

test('actions name the expected account and never report an unconfirmed deletion', async (t) => {
  const signal = new AbortController().signal;
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true }));
  assert.equal(await changeAccount('sign-out', 'a', signal), 'done');
  assert.deepEqual(fetch.mock.calls[0].arguments[1]?.headers, {
    'Content-Type': 'application/json',
    'X-ClickCue-Account': 'a',
  });
  for (const [status, expected] of [
    [401, 'expired'],
    [409, 'changed'],
    [400, 'recent'],
  ] as const) {
    fetch.mock.mockImplementationOnce(async () =>
      Response.json({ code: 'SESSION_EXPIRED' }, { status }),
    );
    assert.equal(await changeAccount('delete-user', 'a', signal), expected);
  }
  for (const response of [
    Response.json({ success: false }),
    Response.json({}, { status: 400 }),
    new Response(null, { status: 503 }),
  ]) {
    fetch.mock.mockImplementationOnce(async () => response);
    await assert.rejects(changeAccount('delete-user', 'a', signal));
  }
});
