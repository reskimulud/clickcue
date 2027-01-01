import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { TestContext } from 'node:test';
import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AccountDatabase } from '../src/accounts/account-database.js';
import { AppModule } from '../src/app.module.js';
import { apiAdapter } from '../src/fastify.js';

export const origin = 'https://studio.example.test';
export const settings = () => ({
  ACCOUNT_ORIGIN: origin,
  SYNC_ENABLED: 'true',
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://localhost/fixture',
  AUTH_SECRET: randomUUID(),
  CRON_SECRET: randomUUID(),
  GOOGLE_OAUTH_CLIENT_ID: 'fixture',
  GOOGLE_OAUTH_CLIENT_SECRET: 'fixture',
});

export async function start(t: TestContext) {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, apiAdapter(), {
    logger: false,
    abortOnError: false,
  });
  t.after(() => app.close());
  await app.init();
  return app;
}

export class Browser {
  cookie = '';
  account = '';

  constructor(
    private app: NestFastifyApplication,
    private site = origin,
    private address = '203.0.113.7',
  ) {}

  async send(path: string, payload?: Record<string, unknown>, site = this.site) {
    const result = await this.app.inject({
      url: '/account' + path,
      method: payload ? 'POST' : 'GET',
      remoteAddress: this.address,
      headers: {
        origin: site,
        cookie: this.cookie,
        'user-agent': 'Private Browser',
        'x-clickcue-account': this.account,
      },
      payload,
    });
    assert.match(String(result.headers['cache-control']), /no-store/);
    return result;
  }

  async callback(query: string, oauth_query?: string) {
    const start = oauth_query
      ? await this.send('/assistants/sign-in', { oauth_query })
      : await this.send('/sign-in/social', {
          provider: 'google',
          callbackURL: '/studio',
          scopes: ['profile'],
        });
    assert.equal(start.statusCode, 200, start.body);
    const url = new URL(start.json().url);
    assert.equal(url.origin, 'https://accounts.google.com');
    assert.equal(url.searchParams.get('redirect_uri'), this.site + '/account/callback/google');
    assert.equal(url.searchParams.get('prompt'), 'select_account');
    assert.equal(url.searchParams.get('scope'), 'openid email');
    this.cookie = start.cookies.map(({ name, value }) => name + '=' + value).join('; ');
    const state = url.searchParams.get('state');
    const result = await this.send('/callback/google?' + query + '&state=' + state);
    assert.equal(result.statusCode, 302, result.body);
    return result;
  }

  async login(code: string, oauth_query?: string) {
    const result = await this.callback('code=' + code, oauth_query);
    assert.equal(
      result.headers.location,
      oauth_query ? '/assistant/connect?' + new URLSearchParams(oauth_query).toString() : '/studio',
    );
    const token = result.cookies.find((c) => c.name.includes('session_token'));
    assert.ok(token?.httpOnly && token.sameSite === 'Lax' && !token.domain);
    assert.equal(Boolean(token.secure), this.site.startsWith('https:'));
    this.cookie = token.name + '=' + token.value;
    const session = (await this.send('/get-session')).json();
    this.account = session.user.id;
    assert.deepEqual(session, { user: { id: this.account, email: code + '@example.test' } });
  }
}
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

export async function fakeGoogle(
  input: Request | string | URL,
  init?: RequestInit,
): Promise<Response> {
  const url = input instanceof Request ? input.url : String(input);
  const code = new URLSearchParams(String(init?.body)).get('code');
  if (url !== 'https://oauth2.googleapis.com/token' || !code)
    throw new Error(`Unexpected request to ${url}`);
  if (code === 'down') throw new Error('Provider unavailable');
  const claims = {
    sub: `google-${code}`,
    email: `${code}@example.test`,
    email_verified: true,
    name: 'Private Name',
    picture: 'https://example.test/private.jpg',
  };
  return Response.json({
    access_token: 'private-access-token',
    refresh_token: 'private-refresh-token',
    id_token: [encode({ alg: 'none' }), encode(claims), 'unsigned'].join('.'),
    token_type: 'Bearer',
  });
}

export async function setupProject(
  t: TestContext,
  options?: { secret: string; address: string; voice?: boolean },
) {
  assert.ok(process.env.TEST_DATABASE_URL, 'Use a migrated disposable PostgreSQL database');
  const config = settings();
  t.mock.property(process, 'env', {
    ...config,
    AUTH_SECRET: options?.secret ?? config.AUTH_SECRET,
    ...(options?.voice && { GOOGLE_TTS_API_KEY: 'fixture-only' }),
  });
  t.mock.method(globalThis, 'fetch', fakeGoogle);
  const app = await start(t);
  const db = app.get(AccountDatabase).options!.client;
  const a = new Browser(app, origin, options?.address);
  const peer = await start(t);
  const b = new Browser(peer, origin, options?.address);
  const cleanup = async () => {
    const headers = { authorization: 'Bearer ' + process.env.CRON_SECRET };
    const response = await peer.inject({ url: '/internal/account-cleanup', headers });
    assert.equal(response.statusCode, 204, response.body);
  };
  const names = [randomUUID(), randomUUID()];
  t.after(async () => {
    await db.user.deleteMany({ where: { email: { in: names.map((id) => id + '@example.test') } } });
    await db.$disconnect();
  });
  await a.login(names[0]);
  const { id } = (await a.send('/projects', { localId: 'local' })).json();
  assert.ok(id);
  return { a, b, app, peer, cleanup, db, id, path: '/projects/' + id, other: names[1] };
}
