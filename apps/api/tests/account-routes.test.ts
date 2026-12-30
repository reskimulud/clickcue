import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { AccountDatabase } from '../src/accounts/account-database.js';
import { ProjectService } from '../src/accounts/project.service.js';
import { Browser, fakeGoogle, settings, start } from './account-fixture.js';

async function setup(t: TestContext) {
  t.mock.property(process, 'env', settings());
  t.mock.method(globalThis, 'fetch', fakeGoogle);
  const app = await start(t);
  const store = app.get(AccountDatabase);
  const options = store.options!;
  const database = memoryAdapter({ user: [], account: [], session: [], verification: [] });
  const upsert = t.mock.fn(async () => ({ count: 1 }));
  const client = {
    accountLimit: { upsert },
    session: { deleteMany: async () => ({ count: 1 }) },
  } as unknown as typeof options.client;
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

test('guards and pipes pass only the session owner and validated project DTO to the service', async (t) => {
  const { app, browser } = await setup(t);
  const a = browser();
  const create = t.mock.method(app.get(ProjectService), 'create', async () => ({
    id: 'server-id',
    localId: 'song',
  }));
  const payload = { id: 'client-id', localId: 'song', userId: 'other', title: 'private' };
  assert.equal((await a.send('/projects', payload)).statusCode, 401);
  await a.login('active');
  const owner = a.account;
  a.account = 'stale';
  const rejected = await a.send('/projects', payload);
  assert.equal(rejected.statusCode, 409);
  assert.deepEqual(rejected.json(), { code: 'ACCOUNT_CHANGED' });
  a.account = owner;
  const invalid = await a.send('/projects', { localId: '   ' });
  assert.equal(invalid.statusCode, 422);
  assert.deepEqual(invalid.json(), { code: 'INVALID_SONG' });
  assert.equal(create.mock.callCount(), 0);
  const accepted = await a.send('/projects', payload);
  assert.equal(accepted.statusCode, 200);
  assert.deepEqual(accepted.json(), { id: 'server-id', localId: 'song' });
  assert.deepEqual(create.mock.calls[0].arguments, [owner, { localId: 'song' }]);
});

test('privacy middleware covers rejected requests and leaves other modules alone', async (t) => {
  const { app } = await setup(t);
  const unknown = await app.inject({ url: '/account/unregistered' });
  assert.equal(unknown.statusCode, 404);
  assert.equal(unknown.headers['cache-control'], 'private, no-store');
  assert.equal(unknown.headers['referrer-policy'], 'no-referrer');
  const health = await app.inject({ url: '/health' });
  assert.equal(health.statusCode, 200);
  assert.equal(health.headers['referrer-policy'], undefined);
});

test('HTTP sign-in and cookie expiry work only on the local development origin', async (t) => {
  const { app } = await setup(t);
  const local = 'http://localhost:3000';
  const browser = new Browser(app, local);
  process.env.ACCOUNT_ORIGIN = local;
  for (const mode of ['production', 'test']) {
    process.env.NODE_ENV = mode;
    assert.equal((await browser.send('/get-session')).statusCode, 404);
  }
  process.env.NODE_ENV = 'development';
  process.env.VERCEL_ENV = 'production';
  assert.equal((await browser.send('/get-session')).statusCode, 404);
  delete process.env.VERCEL_ENV;
  for (const origin of [
    'http://localhost:3001',
    'http://localhost:3000/path',
    'http://elsewhere.test',
  ]) {
    process.env.ACCOUNT_ORIGIN = origin;
    assert.equal((await browser.send('/get-session')).statusCode, 404);
  }
  process.env.ACCOUNT_ORIGIN = local;
  await browser.login('localhost');
  const logout = await browser.send('/sign-out', {});
  assert.equal(logout.statusCode, 200);
  assert.equal(logout.cookies[0].name, browser.cookie.split('=')[0]);
  assert.equal(logout.cookies[0].maxAge, 0);
  assert.ok(logout.cookies[0].httpOnly && !logout.cookies[0].secure);
});

test('HTTPS logout still clears the secure session cookie', async (t) => {
  const { browser } = await setup(t);
  const a = browser();
  await a.login('secure');
  const response = await a.send('/sign-out', {});
  assert.equal(response.statusCode, 200);
  assert.ok(response.cookies[0].secure && response.cookies[0].httpOnly);
  assert.equal(response.cookies[0].maxAge, 0);
});

test('sync can be disabled independently of Google sign-in, sessions and sign-out', async (t) => {
  const { browser } = await setup(t);
  delete process.env.SYNC_ENABLED;
  const a = browser();
  await a.login('without-sync');
  for (const path of [
    '/projects',
    '/projects/id',
    '/projects/id/revisions/revision',
    '/projects/id/clips/hash',
  ])
    assert.equal((await a.send(path)).statusCode, 404);
  for (const path of [
    '/projects',
    '/projects/id/revisions',
    '/projects/id/clips',
    '/projects/id/delete',
  ])
    assert.equal((await a.send(path, {})).statusCode, 404);
  assert.equal((await a.send('/sign-out', {})).statusCode, 200);
});

test('scheduled cleanup fails visibly when the database is unconfigured', async (t) => {
  const config = { ...settings(), DATABASE_URL: '' };
  t.mock.property(process, 'env', config);
  const app = await start(t);
  const url = '/internal/account-cleanup';
  const headers = { authorization: 'Bearer ' + config.CRON_SECRET };
  assert.equal((await app.inject({ url })).statusCode, 404);
  const result = await app.inject({ url, headers });
  assert.equal(result.statusCode, 503);
  assert.equal(result.body, '');
});
