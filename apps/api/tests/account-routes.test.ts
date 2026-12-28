import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { AccountDatabase } from '../src/accounts/account-database.js';
import { Browser, fakeGoogle, settings, start } from './account-fixture.js';

async function setup(t: TestContext) {
  t.mock.property(process, 'env', settings());
  t.mock.method(globalThis, 'fetch', fakeGoogle);
  const app = await start(t);
  const store = app.get(AccountDatabase);
  const options = store.options!;
  const database = memoryAdapter({ user: [], account: [], session: [], verification: [] });
  const upsert = t.mock.fn(async () => ({ count: 1 }));
  const client = { accountLimit: { upsert } } as unknown as typeof options.client;
  t.mock.getter(store, 'options', () => ({ ...options, client, database }));
  return { app, upsert, browser: () => new Browser(app) };
}

test('disabled or invalid web origins and previews expose no account routes', async (t) => {
  t.mock.property(process, 'env', settings());
  const app = await start(t);
  const browser = new Browser(app);
  for (const value of ['', 'http://studio.test', 'https://studio.test/path', 'invalid']) {
    process.env.ACCOUNT_ORIGIN = value;
    assert.equal((await browser.send('/get-session')).statusCode, 404);
  }
  process.env.ACCOUNT_ORIGIN = settings().ACCOUNT_ORIGIN;
  process.env.VERCEL_ENV = 'preview';
  assert.equal((await browser.send('/get-session')).statusCode, 404);
  const url = '/internal/account-cleanup';
  assert.equal((await app.inject({ url })).statusCode, 404);
  const headers = { authorization: 'Bearer ' + process.env.CRON_SECRET };
  assert.equal((await app.inject({ url, headers })).statusCode, 204);
});

test('only expected methods, browser origin and Studio return path are accepted', async (t) => {
  const { app, browser } = await setup(t);
  const a = browser();
  const other = 'https://other.example.test';
  assert.equal((await a.send('/get-session')).json(), null);
  assert.equal((await a.send('/projects')).statusCode, 401);
  assert.equal((await a.send('/token', {})).statusCode, 404);
  assert.equal((await a.send('/delete-user')).statusCode, 404);
  assert.equal((await a.send('/projects/id', {})).statusCode, 404);
  const wrong = { provider: 'google', callbackURL: other + '/studio' };
  assert.equal((await a.send('/sign-in/social', wrong)).statusCode, 403);
  for (const path of ['/sign-out', '/delete-user', '/projects', '/sign-in/social'])
    assert.equal((await a.send(path, {}, other)).statusCode, 403);
  const url = '/account/sign-out';
  assert.equal((await app.inject({ method: 'POST', url, payload: {} })).statusCode, 403);
  const headers = { origin: settings().ACCOUNT_ORIGIN };
  assert.equal((await app.inject({ method: 'POST', url, headers, payload: 'x' })).statusCode, 415);
});

test('cancelled or failed OAuth cannot replace a session or leak provider details', async (t) => {
  const { browser } = await setup(t);
  const a = browser();
  await a.login('active');
  const b = browser();
  const cancel = await b.callback('error=access_denied&error_description=private');
  assert.equal(cancel.headers.location, '/studio?account=cancelled');
  const failed = await b.callback('code=down');
  assert.equal(failed.headers.location, '/studio?account=error');
  assert.equal((await b.send('/get-session')).json(), null);
  assert.equal((await a.send('/get-session')).json().user.id, a.account);
  assert.equal((await a.send('/projects', { localId: '' })).statusCode, 422);
  assert.equal((await a.send('/projects', { localId: 'x'.repeat(129) })).statusCode, 422);
  const other = browser();
  await other.login('active');
  assert.equal((await a.send('/revoke-other-sessions', {})).statusCode, 200);
  assert.equal((await other.send('/projects')).statusCode, 401);
  a.account = 'stale';
  assert.equal((await a.send('/delete-user', {})).statusCode, 409);
});

test('throttling or unavailable storage preserves the browser cookie', async (t) => {
  const { browser, upsert } = await setup(t);
  const a = browser();
  await a.login('active');
  upsert.mock.mockImplementationOnce(async () => ({ count: 61 }));
  const limited = await a.send('/get-session');
  assert.equal(limited.statusCode, 429);
  assert.equal(limited.cookies.length, 0);
  upsert.mock.mockImplementationOnce(async () => {
    throw new Error('private database details');
  });
  const failed = await a.send('/sign-out', {});
  assert.equal(failed.statusCode, 503);
  assert.deepEqual(failed.json(), { code: 'ACCOUNT_UNAVAILABLE' });
  assert.equal(failed.cookies.length, 0);
});
