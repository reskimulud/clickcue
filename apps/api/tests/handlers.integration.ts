import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { AccountDatabase } from '../src/accounts/account-database.js';
import { Browser, fakeGoogle, settings, start } from './account-fixture.js';

async function setup(t: TestContext) {
  assert.ok(
    process.env.TEST_DATABASE_URL,
    'Set TEST_DATABASE_URL to a migrated disposable database',
  );
  t.mock.property(process, 'env', settings());
  t.mock.method(globalThis, 'fetch', fakeGoogle);
  const app = await start(t);
  const db = app.get(AccountDatabase).options!.client;
  const first = randomUUID();
  const second = randomUUID();
  t.after(async () => {
    await db.user.deleteMany({
      where: { email: { in: [first, second].map((id) => id + '@example.test') } },
    });
    await db.$disconnect();
  });
  return { app, db, first, second, browser: () => new Browser(app) };
}

test('real Prisma sessions, privacy, ownership and fresh deletion across devices', async (t) => {
  const { db, first, second, browser } = await setup(t);
  const a = browser(),
    b = browser(),
    lost = browser();
  await a.login(first);
  await lost.login(first);
  await b.login(second);
  const userId = a.account;
  const where = { userId };
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  assert.equal(user.name, '');
  assert.equal(user.image, null);
  const account = await db.account.findFirstOrThrow({ where });
  assert.equal(account.accountId, 'google-' + first);
  assert.deepEqual(
    [account.accessToken, account.refreshToken, account.idToken],
    [null, null, null],
  );
  const sessions = await db.session.findMany({ where });
  assert.equal(sessions.length, 2);
  for (const s of sessions) {
    assert.equal(s.ipAddress, null);
    assert.equal(s.userAgent, null);
    assert.ok(Math.abs(s.expiresAt.getTime() - s.createdAt.getTime() - 30 * 86400000) < 1000);
  }
  const forged = browser();
  forged.cookie = a.cookie.split('=')[0] + '=' + sessions[0].token;
  assert.equal((await forged.send('/get-session')).json(), null);
  assert.deepEqual((await a.send('/projects')).json(), []);
  const payload = { localId: 'song', id: 'forged', userId: b.account };
  const [one, retry] = await Promise.all([
    a.send('/projects', payload),
    a.send('/projects', payload),
  ]);
  assert.equal(one.statusCode, 200, one.body);
  assert.deepEqual(one.json(), retry.json());
  const project = one.json();
  assert.ok(project.id && project.id !== 'forged');
  const other = (await b.send('/projects', payload)).json();
  assert.notEqual(other.id, project.id);
  assert.deepEqual((await a.send('/projects/' + project.id)).json(), { ...project, revisions: [] });
  assert.equal((await b.send('/projects/' + project.id)).statusCode, 404);
  b.account = userId;
  for (const path of ['/projects', '/delete-user', '/sign-out', '/revoke-other-sessions'])
    assert.equal((await b.send(path, {})).statusCode, 409);
  b.account = (await b.send('/get-session')).json().user.id;
  assert.equal((await a.send('/revoke-other-sessions', {})).statusCode, 200);
  assert.equal((await lost.send('/get-session')).json(), null);
  assert.equal((await lost.send('/projects')).statusCode, 401);
  assert.equal((await a.send('/sign-out', {})).statusCode, 200);
  assert.equal((await a.send('/get-session')).json(), null);

  await a.login(first);
  await db.session.updateMany({ where, data: { createdAt: new Date(Date.now() - 601000) } });
  assert.equal((await a.send('/delete-user', {})).statusCode, 400);
  await lost.login(first);
  assert.equal((await lost.send('/delete-user', {})).statusCode, 200);
  assert.equal((await a.send('/get-session')).json(), null);
  assert.equal(await db.user.count({ where: { id: userId } }), 0);
  assert.equal(await db.session.count({ where }), 0);
  assert.equal(await db.account.count({ where }), 0);
  assert.equal(await db.project.count({ where }), 0);
  assert.deepEqual((await b.send('/projects')).json(), [other]);
});

test('another instance accepts the session and serializes the last project slot', async (t) => {
  const { db, first, browser } = await setup(t);
  const a = browser();
  const b = new Browser(await start(t));
  await a.login(first);
  b.cookie = a.cookie;
  b.account = a.account;
  await db.project.createMany({
    data: Array.from({ length: 49 }, () => ({
      userId: a.account,
      id: randomUUID(),
      localId: randomUUID(),
    })),
  });
  const attempts = await Promise.all([
    a.send('/projects', { localId: 'first' }),
    b.send('/projects', { localId: 'second' }),
  ]);
  assert.deepEqual(attempts.map((r) => r.statusCode).sort(), [200, 403]);
  const saved = attempts.find((r) => r.statusCode === 200)!.json();
  assert.deepEqual((await b.send('/projects', { localId: saved.localId })).json(), saved);
  assert.equal((await a.send('/projects')).json().length, 50);
  assert.equal((await b.send('/sign-out', {})).statusCode, 200);
  assert.equal((await a.send('/get-session')).json(), null);
});

test('30 days is a fixed deadline even when Studio is active and cleanup has not run', async (t) => {
  const { app, db, first, second, browser } = await setup(t);
  const day = 86400000;
  const a = browser(),
    b = browser();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await a.login(first);
  const where = { userId: a.account };
  const initial = await db.session.findFirstOrThrow({ where });
  t.mock.timers.tick(29 * day);
  const active = await a.send('/get-session');
  assert.equal(active.json().user.id, a.account);
  assert.equal(active.cookies.length, 0);
  assert.deepEqual((await db.session.findFirstOrThrow({ where })).expiresAt, initial.expiresAt);
  t.mock.timers.tick(day + 1000);
  assert.equal((await a.send('/get-session')).json(), null);
  assert.equal((await a.send('/projects')).statusCode, 401);

  // Exercise the scheduled route with an expired row that has seen no requests.
  t.mock.timers.reset();
  // Better Auth can sweep all expired verification records during login.
  // Never apply this test's future clock to codes issued by parallel OAuth tests.
  await b.login(second);
  await db.session.create({
    data: { ...initial, id: randomUUID(), token: randomUUID(), expiresAt: new Date(0) },
  });
  const url = '/internal/account-cleanup';
  const headers = { authorization: 'Bearer ' + process.env.CRON_SECRET };
  assert.equal(
    (await app.inject({ url, headers: { authorization: 'Bearer ' + randomUUID() } })).statusCode,
    404,
  );
  assert.ok(await db.session.count({ where }));
  assert.equal((await app.inject({ url, headers })).statusCode, 204);
  assert.equal(await db.session.count({ where }), 0);
  assert.equal((await b.send('/get-session')).json().user.id, b.account);
});

test('two API instances share one atomic window and reset in the next minute', async (t) => {
  const { app } = await setup(t);
  const other = await start(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const clients = [new Browser(app), new Browser(other)];
  const calls = Array.from({ length: 61 }, (_, i) => clients[i % 2].send('/get-session'));
  const results = await Promise.all(calls);
  assert.equal(results.filter((r) => r.statusCode === 200).length, 60);
  assert.equal(results.filter((r) => r.statusCode === 429).length, 1);
  t.mock.timers.tick(60000);
  assert.equal((await clients[1].send('/get-session')).statusCode, 200);
});
