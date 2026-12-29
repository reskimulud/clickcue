import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { AccountDatabase } from '../src/accounts/account-database.js';
import { AccountService } from '../src/accounts/account.service.js';
import { Browser, settings, start } from './account-fixture.js';
import { attempt, mp3 } from './song-fixture.js';

const code = 'synthetic-link'.padEnd(32, '_');
const fingerprint = createHash('sha256').update(code).digest('hex');
const revision = randomUUID();

async function setup(t: TestContext) {
  t.mock.property(process, 'env', { ...settings(), SHARING_ENABLED: 'true' });
  const app = await start(t);
  const store = app.get(AccountDatabase);
  const options = store.required;
  const upsert = t.mock.fn(async () => ({ count: 1 }));
  const query = t.mock.fn(async () => [] as unknown[]);
  const pins = t.mock.fn();
  const state = { count: 0, schema: 1, missing: false };
  const create = t.mock.fn(
    async ({ data }: { data: { id: string; createdAt: Date; expiresAt: Date } }) => {
      const { id, createdAt, expiresAt } = data;
      return { id, createdAt, expiresAt };
    },
  );
  const tx = {
    $queryRaw: () => [{ head: revision, schema: 1 }],
    $executeRaw: pins,
    revision: { findUnique: () => (state.missing ? null : { schema: state.schema }) },
    share: { create, count: () => state.count, deleteMany: () => ({ count: 1 }) },
  };
  const client = {
    $transaction: (run: (db: typeof tx) => unknown) => run(tx),
    accountLimit: { upsert },
    $queryRaw: query,
    project: { findFirst: () => ({ id: 'song' }) },
    share: { findMany: () => [] },
  } as unknown as typeof options.client;
  t.mock.getter(store, 'options', () => ({ ...options, client }));
  const session = t.mock.method(app.get(AccountService), 'session', async () => ({
    id: 'session',
    user: { id: 'owner', email: 'owner@example.test' },
  }));
  const owner = new Browser(app);
  owner.account = 'owner';
  const read = (token = code, suffix = '') =>
    app.inject({
      url: '/account/shared' + suffix,
      headers: { 'x-clickcue-share': token },
      remoteAddress: '203.0.113.8',
    });
  return { app, owner, query, create, pins, state, session, read, upsert };
}

test('owner routes validate the request before issuing a one-time code and setting retention', async (t) => {
  const { owner, create, pins, state } = await setup(t);
  const path = '/projects/song/shares';
  const send = (data: Record<string, unknown>) => owner.send(path, data);
  owner.account = 'other';
  assert.equal((await send({ revision })).statusCode, 409);
  owner.account = 'owner';
  assert.equal(
    (await owner.send(path, { revision }, 'https://other.example.test')).statusCode,
    403,
  );
  for (const input of [
    {},
    { revision: 'bad' },
    ...[0, 8, 91, null, '7', false].map((days) => ({ revision, days })),
  ]) {
    const result = await send(input);
    assert.equal(result.statusCode, 422);
    assert.deepEqual(result.json(), { code: 'INVALID_SHARE' });
  }
  state.missing = true;
  assert.equal((await send({ revision })).json().code, 'REVISION_NOT_FOUND');
  state.missing = false;
  state.schema = 2;
  assert.equal((await send({ revision })).json().code, 'OUTDATED');
  state.schema = 1;
  state.count = 20;
  assert.equal((await send({ revision })).json().code, 'TOO_MANY_LINKS');
  assert.equal(create.mock.callCount(), 0);
  state.count = 0;
  const result = await send({ revision, code, userId: 'other', projectId: 'other' });
  assert.equal(result.statusCode, 200);
  const link = result.json();
  assert.notEqual(link.code, code);
  assert.equal(link.id, createHash('sha256').update(link.code).digest('hex'));
  assert.equal(JSON.stringify(create.mock.calls[0].arguments).includes(link.code), false);
  assert.deepEqual((await owner.send(path)).json(), []);
  assert.equal((await owner.send(path + '/' + link.id + '/delete', {})).statusCode, 200);
  assert.equal(pins.mock.callCount(), 2);
});

test('public reads ignore cookies and query strings, select only snapshot data and redact errors', async (t) => {
  const { app, read, query, session } = await setup(t);
  const url = '/account/shared';
  const missing = { code: 'SHARE_NOT_FOUND' };
  assert.deepEqual((await app.inject({ url: url + '?code=ignored' })).json(), missing);
  assert.deepEqual((await read('short')).json(), missing);
  assert.deepEqual((await read(code, '/clips/bad')).json(), missing);
  assert.equal(
    (await app.inject({ url, headers: { origin: 'https://other.example.test' } })).statusCode,
    403,
  );
  assert.equal(query.mock.callCount(), 0);
  const { song, clips } = attempt();
  const expiresAt = new Date().toISOString();
  const row = {
    schema: 1,
    expiresAt,
    content: { song: { ...song, private: true }, clips },
    projectId: 'private',
  };
  query.mock.mockImplementationOnce(async () => [row]);
  const response = await app.inject({
    url,
    headers: { 'x-clickcue-share': code, cookie: 'private' },
  });
  assert.deepEqual(response.json(), { schema: 1, expiresAt, content: { song, clips } });
  assert.equal(response.headers['cache-control'], 'private, no-store');
  assert.deepEqual(query.mock.calls[0].arguments.slice(1), [fingerprint]);
  query.mock.mockImplementationOnce(async () => [{ schema: 2 }]);
  assert.equal((await read()).json().code, 'OUTDATED');
  assert.deepEqual((await read()).json(), missing);
  const clip = '/clips/' + 'b'.repeat(64);
  query.mock.mockImplementationOnce(async () => [{ audio: Buffer.from(mp3(), 'base64') }]);
  assert.deepEqual((await read(code, clip)).json(), { base64: mp3() });
  assert.deepEqual((await read(code, clip)).json(), missing);
  query.mock.mockImplementationOnce(async () => {
    throw new Error('private details');
  });
  assert.deepEqual((await read()).json(), { code: 'ACCOUNT_UNAVAILABLE' });
  assert.equal(session.mock.callCount(), 0);
});

test('address and link counters are independent and stop excess reads before accessing songs', async (t) => {
  const { query, read, upsert } = await setup(t);
  upsert.mock.mockImplementationOnce(async () => ({ count: 301 }));
  assert.equal((await read()).statusCode, 429);
  assert.equal(upsert.mock.callCount(), 1);
  upsert.mock.mockImplementationOnce(async () => ({ count: 300 }));
  upsert.mock.mockImplementationOnce(async () => ({ count: 601 }));
  const blocked = await read();
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.headers['retry-after'], '60');
  assert.deepEqual(blocked.json(), { code: 'RATE_LIMIT' });
  assert.equal(query.mock.callCount(), 0);
  const writes = JSON.stringify(upsert.mock.calls.map((call) => call.arguments));
  for (const value of [code, fingerprint, '203.0.113.8']) assert.ok(!writes.includes(value));
});

test('sharing defaults off and cannot be enabled in previews', async (t) => {
  const { read, owner, upsert } = await setup(t);
  delete process.env.SHARING_ENABLED;
  for (const preview of [false, true]) {
    if (preview) Object.assign(process.env, { SHARING_ENABLED: 'true', VERCEL_ENV: 'preview' });
    assert.equal((await read()).statusCode, 404);
    assert.equal((await owner.send('/projects/song/shares')).statusCode, 404);
  }
  assert.equal(upsert.mock.callCount(), 0);
});
