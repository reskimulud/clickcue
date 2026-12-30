import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { AccountDatabase } from '../src/accounts/account-database.js';
import { AccountService } from '../src/accounts/account.service.js';
import { MaintenanceService } from '../src/accounts/maintenance.service.js';
import { ConnectionService } from '../src/mcp/connection.service.js';
import { consent, requireRedirect } from '../src/mcp/mcp.dto.js';
import { ClientMetadata } from '../src/mcp/provider.js';
import { Browser, origin, settings, start } from './account-fixture.js';

const client = 'https://client.example.com/app.json';
const redirect = 'https://client.example.com/callback';
const songs = [randomUUID()];
const resource = '/.well-known/oauth-protected-resource/mcp';
const authorization = '/.well-known/oauth-authorization-server/account';

async function setup(t: TestContext) {
  t.mock.property(process, 'env', {
    ...settings(),
    MCP_ENABLED: 'true',
    MCP_DRAFTS_ENABLED: 'true',
    MCP_SPEECH_ENABLED: 'true',
  });
  const app = await start(t);
  const browser = new Browser(app);
  browser.account = 'owner';
  const session = { id: 'session', user: { id: browser.account, email: 'fixture@example.test' } };
  const owner = t.mock.method(app.get(AccountService), 'session', async () => session);
  const limit = t.mock.method(app.get(MaintenanceService), 'allowed', async () => true);
  return { app, owner, limit, browser, session };
}

test('the switch, sync, preview and address checks precede authentication', async (t) => {
  const { app, limit, owner } = await setup(t);
  for (const key of ['SYNC_ENABLED', 'MCP_ENABLED', 'VERCEL_ENV']) {
    process.env[key] = key === 'VERCEL_ENV' ? 'preview' : 'false';
    for (const url of [
      resource,
      authorization,
      '/account/assistants',
      '/account/oauth2/authorize',
      '/account/jwks',
      '/mcp',
    ]) {
      const response = await app.inject({ url, method: url === '/mcp' ? 'POST' : 'GET' });
      assert.equal(response.statusCode, 404);
      assert.match(String(response.headers['cache-control']), /no-store/);
    }
    process.env[key] = 'true';
  }
  delete process.env.VERCEL_ENV;
  assert.equal(limit.mock.callCount(), 0);
  limit.mock.mockImplementation(async () => false);
  for (const url of ['/mcp', resource, '/account/assistants']) {
    const r = await app.inject({ url, method: url === '/mcp' ? 'POST' : 'GET' });
    assert.equal(r.statusCode, 429);
    assert.equal(r.headers['retry-after'], '60');
  }
  assert.equal(owner.mock.callCount(), 0);
});

test('discovery advertises the configured web origin, two scopes and no refresh', async (t) => {
  const { app } = await setup(t);
  const metadata = await app.inject({ url: resource, headers: { host: 'other.example.test' } });
  assert.equal(metadata.statusCode, 200);
  assert.equal(metadata.headers['referrer-policy'], 'no-referrer');
  assert.equal(metadata.json().resource, origin + '/mcp');
  assert.deepEqual(metadata.json().authorization_servers, [origin + '/account']);
  assert.deepEqual(metadata.json().scopes_supported, ['songs:read', 'drafts:write']);
  const issuer = await app.inject({ url: authorization });
  assert.equal(issuer.json().issuer, origin + '/account');
  assert.deepEqual(issuer.json().grant_types_supported, ['authorization_code']);
  const response = await app.inject({
    url: '/mcp',
    method: 'POST',
    payload: {},
    headers: { cookie: 'session=fixture' },
  });
  assert.equal(response.statusCode, 401);
  assert.equal((await app.inject({ url: '/mcp' })).statusCode, 401);
  assert.ok(String(response.headers['www-authenticate']).includes(origin + resource));
  assert.equal(
    (await app.inject({ url: '/mcp', method: 'POST', headers: { origin: 'https://foreign.test' } }))
      .statusCode,
    403,
  );
  assert.equal(
    (await app.inject({ url: '/mcp', method: 'POST', payload: { text: 'a'.repeat(256 * 1024) } }))
      .statusCode,
    413,
  );
  assert.equal(
    (await app.inject({ url: '/account/oauth2/token', method: 'POST', payload: {} })).statusCode,
    415,
  );
  assert.equal(app.get(ClientMetadata).fetch, fetchClientMetadataResource);
});

test('web callbacks must stay on the HTTPS client origin', () => {
  const query = new URLSearchParams({ client_id: client, redirect_uri: redirect, sig: 'fixture' });
  assert.equal(requireRedirect(query).callback.href, redirect);
  const accept = { accept: true, scope: 'songs:read', oauth_query: query.toString() };
  assert.equal(consent(accept).callback.origin, new URL(client).origin);
  for (const invalid of [
    { accept: false },
    { scope: 'openid' },
    { oauth_query: 'client_id=x' },
    { scope: undefined },
    { other: true },
  ])
    assert.throws(() => consent({ ...accept, ...invalid }));
  for (const url of [
    'http://client.example.com/',
    'https://other.example.com/callback',
    redirect + '#fragment',
    'https://user@client.example.com/',
    'https://client.example.com:8080/callback',
    'file:///private',
    'invalid',
  ]) {
    query.set('redirect_uri', url);
    assert.throws(() => requireRedirect(query));
  }
  query.set('redirect_uri', redirect);
  query.append('client_id', client);
  assert.throws(() => requireRedirect(query));
});

test('native callbacks require a literal loopback IP, a port and a single S256 challenge', () => {
  const params = new URLSearchParams({
    client_id: client,
    redirect_uri: 'http://127.0.0.1:49152/callback',
    code_challenge_method: 'S256',
    code_challenge: 'a'.repeat(43),
  });
  for (const host of ['127.0.0.1:49152', '[::1]:51000']) {
    const uri = 'http://' + host + '/callback';
    params.set('redirect_uri', uri);
    assert.equal(requireRedirect(params).callback.href, uri);
  }
  for (const field of ['client_id', 'redirect_uri', 'code_challenge_method', 'code_challenge']) {
    const duplicate = new URLSearchParams(params);
    duplicate.append(field, params.get(field)!);
    assert.throws(() => requireRedirect(duplicate));
    duplicate.delete(field);
    assert.throws(() => requireRedirect(duplicate));
  }
  for (const host of [
    '127.0.0.1',
    '127.0.0.1:0',
    '127.0.0.1:65536',
    '127.1:49152',
    'localhost:49152',
    '127.0.0.2:49152',
    '127.0.0.1.example.test:49152',
    'user@127.0.0.1:49152',
    '[::2]:49152',
  ]) {
    const bad = new URLSearchParams(params);
    bad.set('redirect_uri', 'http://' + host + '/callback');
    assert.throws(() => requireRedirect(bad));
  }
  for (const patch of [
    { client_id: 'http://127.0.0.1:49152/client.json' },
    { redirect_uri: 'http://127.0.0.1:49152/callback#' },
    { code_challenge_method: 'plain' },
    { code_challenge: 'short' },
  ]) {
    const bad = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) bad.set(key, value);
    assert.throws(() => requireRedirect(bad));
  }
});

test('connection routes bind choices to a live session and verified client consent', async (t) => {
  const { app, browser, limit } = await setup(t);
  const expiresAt = new Date(Date.now() + 60000);
  const state = { live: true, consent: true, count: 1 };
  const row = {
    id: 'grant',
    clientId: client,
    client: { name: 'Test assistant' },
    songs: [{ project: { title: 'Chosen' } }],
    drafts: true,
    speech: true,
    characters: 0,
    expiresAt,
  };
  const create = t.mock.fn(() => ({ id: row.id }));
  const remove = t.mock.fn();
  const tx = {
    $queryRaw: () => [],
    session: { findFirst: () => (state.live ? { expiresAt } : null) },
    oauthConsent: { findFirst: () => (state.consent ? { id: 'consent' } : null) },
    project: { count: () => state.count },
    assistant: {
      create,
      deleteMany: remove,
      findMany: () => [row],
      findFirst: () => ({ ...row, songs: state.count ? [{ projectId: songs[0] }] : [] }),
    },
  };
  const store = app.get(AccountDatabase);
  const options = store.required;
  const db = { ...tx, $transaction: (run: (client: typeof tx) => unknown) => run(tx) };
  t.mock.getter(store, 'options', () => ({
    ...options,
    client: db as unknown as typeof options.client,
  }));
  const path = '/assistants';
  const send = (extra: object = {}) => browser.send(path, { client, songs, ...extra });
  browser.account = 'switched';
  assert.equal((await send()).statusCode, 409);
  browser.account = 'owner';
  for (const invalid of [
    { client: 'unknown' },
    { userId: 'other' },
    { songs: [] },
    { songs: ['invalid'] },
    { songs: [...songs, ...songs] },
    { drafts: 'yes' },
    { speech: true },
  ])
    assert.equal((await send(invalid)).statusCode, 422);
  state.live = false;
  assert.equal((await send()).statusCode, 401);
  state.live = true;
  state.consent = false;
  assert.equal((await send()).statusCode, 422);
  state.consent = true;
  state.count = 0;
  assert.equal((await send()).statusCode, 404);
  assert.equal(remove.mock.callCount(), 0);
  state.count = 1;
  assert.deepEqual((await send({ drafts: true, speech: true })).json(), { id: 'grant' });
  process.env.MCP_SPEECH_ENABLED = 'false';
  assert.equal((await send({ drafts: true, speech: true })).statusCode, 422);
  process.env.MCP_DRAFTS_ENABLED = 'false';
  assert.equal((await send({ drafts: true })).statusCode, 422);
  assert.equal(create.mock.callCount(), 1);
  const [saved] = (await browser.send(path)).json();
  assert.deepEqual(saved.songs, ['Chosen']);
  assert.equal(saved.client, client);
  assert.equal(saved.sessionId, undefined);
  assert.equal(saved.speech, false);
  assert.equal(saved.drafts, false);
  process.env.MCP_DRAFTS_ENABLED = 'true';
  process.env.MCP_SPEECH_ENABLED = 'true';
  const connections = app.get(ConnectionService);
  const admit = (scope: string) => connections.admit(browser.account, client, scope);
  assert.equal(await admit('drafts:write'), undefined);
  const access = await admit('songs:read');
  assert.ok(access && access !== 'busy' && !access.speech && !access.drafts);
  const full = await admit('songs:read drafts:write');
  assert.ok(full && full !== 'busy' && full.drafts && full.speech);
  assert.equal((await browser.send(path + '/grant/delete', {})).statusCode, 200);
  assert.equal(remove.mock.callCount(), 2);
  limit.mock.mockImplementation(async () => false);
  assert.equal(await admit('songs:read'), 'busy');
  state.count = 0;
  assert.equal(await admit('songs:read'), undefined);
});
