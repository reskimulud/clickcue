import assert from 'node:assert/strict';
import test from 'node:test';
import { Assistant, negotiate, setup, refused, serve } from './mcp-fixture.js';
import { attempt } from './song-fixture.js';
import { ClientMetadata } from '../src/mcp/provider.js';
import { ConnectionService } from '../src/mcp/connection.service.js';

for (const mode of ['auto', 'legacy'] as const)
  test('official client negotiates ' + mode, async (t) => {
    const { app, a, bot, id } = await negotiate(t, mode);
    const access = await app
      .get(ConnectionService)
      .admit(a.account, bot.clientMetadataUrl, 'songs:read');
    assert.ok(access && access !== 'busy');
    assert.deepEqual(access.projects, [id]);
    assert.equal(access.drafts, false);
  });

test('two clients and two accounts keep independent song grants across replicas', async (t) => {
  const { a, b, id, other, app, assistant, db } = await setup(t);
  await b.login(other);
  const one = assistant();
  const two = assistant();
  const second = (await a.send('/projects', { localId: 'other' })).json().id;
  const foreign = (await b.send('/projects', { localId: 'foreign' })).json().id;
  assert.equal((await a.send('/projects/' + second + '/revisions', attempt())).statusCode, 200);
  assert.equal((await b.send('/projects/' + foreign + '/revisions', attempt())).statusCode, 200);
  await one.connect(a, [id, second], true);
  await two.connect(a, [second]);
  const otherClient = new Assistant(serve(app, '192.0.2.88'), new URL(one.clientMetadataUrl).host);
  await otherClient.connect(b, [foreign]);
  const read = (client: Assistant) =>
    app
      .get(ConnectionService)
      .admit(a.account, client.clientMetadataUrl, 'songs:read drafts:write');
  const access = await read(one);
  assert.ok(access && access !== 'busy' && access.drafts);
  assert.deepEqual(access.projects.sort(), [id, second].sort());
  const readonly = await read(two);
  assert.ok(readonly && readonly !== 'busy' && !readonly.drafts);
  assert.deepEqual(readonly.projects, [second]);
  assert.equal((await a.send('/assistants')).json().length, 2);
  assert.equal((await b.send('/assistants')).json().length, 1);
  const wrong = await b.send('/assistants', { client: one.clientMetadataUrl, songs: [id] });
  assert.equal(wrong.statusCode, 404);
  await b.send('/assistants/' + access.id + '/delete', {});
  await one.listTools();
  await otherClient.listTools();
  const again = assistant();
  const returning = new Assistant(serve(app, '192.0.2.89'), new URL(one.clientMetadataUrl).host);
  await returning.connect(a, [second]);
  const replaced = await read(one);
  assert.ok(replaced && replaced !== 'busy' && !replaced.drafts);
  assert.deepEqual(replaced.projects, [second]);
  await one.listTools();
  assert.equal((await a.send('/assistants/' + replaced.id + '/delete', {})).statusCode, 200);
  await refused(one);
  await refused(returning);
  await two.listTools();
  await otherClient.listTools();
  assert.equal((await a.send('/projects/' + second + '/delete', {})).statusCode, 200);
  await refused(two);
  await again.connect(a, [id]);
  assert.equal((await a.send('/delete-user', {})).statusCode, 200);
  await refused(again);
  await otherClient.listTools();
  assert.equal(await db.assistant.count({ where: { userId: a.account } }), 0);
  assert.equal(await db.oauthConsent.count({ where: { userId: a.account } }), 0);
});

test('eight-hour cutoff, live session checks, cleanup, sign-out and disabling MCP', async (t) => {
  const { a, id, db, assistant, cleanup } = await setup(t);
  const bot = assistant();
  const before = Date.now();
  await bot.connect(a, [id]);
  const where = { userId: a.account };
  const row = await db.assistant.findFirstOrThrow({ where });
  const ttl = row.expiresAt.getTime() - before;
  assert.ok(ttl >= 28800000 && ttl <= 28800000 + Date.now() - before);
  process.env.MCP_ENABLED = 'false';
  await assert.rejects(bot.listTools());
  assert.equal(bot.statuses.at(-1), 404);
  assert.equal((await a.send('/projects')).statusCode, 200);
  process.env.MCP_ENABLED = 'true';
  await bot.listTools();
  await db.assistant.updateMany({ where, data: { expiresAt: new Date(0) } });
  await refused(bot);
  assert.deepEqual((await a.send('/assistants')).json(), []);
  await cleanup();
  assert.equal(await db.assistant.count({ where }), 0);
  const next = assistant();
  await next.connect(a, [id]);
  await db.session.updateMany({ where, data: { expiresAt: new Date(0) } });
  await refused(next);
});

test('signing out immediately revokes the session grant', async (t) => {
  const { a, id, db, assistant } = await setup(t);
  const bot = assistant();
  await bot.connect(a, [id]);
  assert.equal((await a.send('/sign-out', {})).statusCode, 200);
  await refused(bot);
  assert.equal(await db.assistant.count({ where: { userId: a.account } }), 0);
});

test('consent is requested again and cannot be altered or bypassed', async (t) => {
  const { a, id, assistant, app } = await setup(t);
  const bot = assistant();
  await bot.connect(a, [id]);
  const oauth_query = await bot.ask(a);
  const info = await a.send(
    '/oauth2/public-client?client_id=' + encodeURIComponent(bot.clientMetadataUrl),
  );
  assert.equal(info.statusCode, 200);
  assert.ok(info.json().client_name);
  const changed = await a.send('/oauth2/consent', {
    accept: true,
    scope: 'songs:read',
    oauth_query: oauth_query + '&extra=1',
  });
  assert.ok(changed.statusCode >= 400);
  const denied = await a.send('/oauth2/consent', { accept: false, oauth_query });
  assert.equal(denied.statusCode, 200);
  const callback = new URL(denied.json().url);
  assert.equal(callback.origin, new URL(bot.clientMetadataUrl).origin);
  assert.equal(callback.searchParams.get('error'), 'access_denied');
  for (const path of ['/oauth2/register', '/oauth2/create-client'])
    assert.equal((await a.send(path, {})).statusCode, 404);
  const token = await app.inject({
    method: 'POST',
    url: '/account/oauth2/token',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: 'grant_type=refresh_token&refresh_token=fixture',
  });
  assert.ok(token.statusCode >= 400);
});

test('the metadata document and callback must belong to the client', async (t) => {
  const { a, assistant, app } = await setup(t);
  const metadata = app.get(ClientMetadata);
  const fetch = t.mock.method(metadata, 'fetch', async () =>
    Response.json({
      client_id: 'https://different.example.com/app',
      client_name: 'Other',
      redirect_uris: ['https://different.example.com/callback'],
    }),
  );
  const url = await assistant().start();
  const request = () => a.send('/oauth2/authorize' + url.search);
  const response = await request();
  assert.ok(response.statusCode >= 400);
  assert.equal(fetch.mock.callCount(), 1);
  url.searchParams.set('redirect_uri', 'https://different.example.com/callback');
  assert.equal((await request()).statusCode, 422);
  url.searchParams.set('redirect_uri', 'https://127.0.0.1/callback');
  url.searchParams.set('client_id', 'https://127.0.0.1/client.json');
  assert.ok((await request()).statusCode >= 400);
  assert.equal(fetch.mock.callCount(), 1);
});

test('a fixed minute is shared across API replicas and pre-auth requests have a separate limit', async (t) => {
  const { app, peer, assistant, a, id, address } = await setup(t);
  const bot = assistant();
  await bot.connect(a, [id]);
  const now = Date.now();
  t.mock.method(Date, 'now', () => now + 60000);
  const request = (index: number, auth: boolean) =>
    (index % 2 ? peer : app).inject({
      method: 'POST',
      url: '/mcp',
      remoteAddress: address + (auth ? ':1' : ':2'),
      headers: {
        accept: 'application/json, text/event-stream',
        ...(auth ? { authorization: 'Bearer ' + bot.issued!.access_token } : {}),
      },
      payload: { jsonrpc: '2.0', method: 'ping', id: index },
    });
  for (const [auth, limit] of [
    [true, 60],
    [false, 120],
  ] as const) {
    const results = await Promise.all(
      Array.from({ length: limit + 1 }, (_, i) => request(i, auth)),
    );
    assert.equal(results.filter((r) => r.statusCode === (auth ? 200 : 401)).length, limit);
    assert.equal(
      results.filter((r) => r.statusCode === 429 && r.headers['retry-after'] === '60').length,
      1,
    );
  }
});

test('bearer, cookie and song data stay out of errors and logs', async (t) => {
  const printed: unknown[] = [];
  for (const level of ['error', 'warn', 'info', 'log', 'debug'] as const)
    t.mock.method(console, level, (...args: unknown[]) => printed.push(args));
  const { a, app, id, assistant, db } = await setup(t);
  const bot = assistant();
  await bot.connect(a, [id]);
  const token = bot.issued!.access_token;
  const { title } = await db.project.findUniqueOrThrow({ where: { id } });
  const authorization = 'Bearer ' + token;
  const session = await app.inject({
    url: '/account/projects',
    headers: { authorization, 'x-clickcue-account': a.account },
  });
  assert.equal(session.statusCode, 401);
  const response = await app.inject({ url: '/mcp', headers: { authorization } });
  assert.equal(response.statusCode, 405);
  const auth = await app.inject({
    url: '/mcp',
    method: 'POST',
    headers: { cookie: a.cookie },
    payload: {},
  });
  assert.equal(auth.statusCode, 401);
  const load = t.mock.method(app.get(ConnectionService), 'admit', async () => {
    throw new Error(title);
  });
  const failed = await app.inject({
    url: '/mcp',
    method: 'POST',
    headers: { authorization },
    payload: { id: 1, jsonrpc: '2.0', method: 'tools/list' },
  });
  assert.equal(load.mock.callCount(), 1);
  assert.equal(failed.statusCode, 503);
  const written = JSON.stringify([printed, failed.body, session.body, auth.body]);
  for (const secret of [id, title, bot.clientMetadataUrl, a.cookie, token, a.account])
    assert.ok(!written.includes(secret));
});

test('revoking a session from a second device ends access without waiting for cleanup', async (t) => {
  const { a, b, assistant, id, db } = await setup(t);
  const { email } = await db.user.findUniqueOrThrow({ where: { id: a.account } });
  await b.login(email.split('@')[0]);
  const bot = assistant();
  await bot.connect(a, [id]);
  assert.equal((await b.send('/revoke-other-sessions', {})).statusCode, 200);
  await refused(bot);
  assert.equal((await b.send('/projects')).statusCode, 200);
});
