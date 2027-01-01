import assert from 'node:assert/strict';
import test from 'node:test';
import config from '../next.config';

function expected(origin: string) {
  return [
    '/account/:path*',
    '/mcp',
    '/.well-known/oauth-protected-resource/mcp',
    '/.well-known/oauth-authorization-server/account',
  ].map((source) => ({ source, destination: origin + source }));
}

test('account requests only proxy to the configured HTTPS origin outside previews', async (t) => {
  t.mock.property(process, 'env', { NODE_ENV: 'test' });
  const routes = config.rewrites!;
  for (const value of ['', 'http://api.test', 'https://a:b@api.test', 'https://api.test/path']) {
    process.env.ACCOUNT_API_ORIGIN = value;
    assert.deepEqual(await routes(), []);
  }
  process.env.ACCOUNT_API_ORIGIN = 'https://api.test/';
  assert.deepEqual(await routes(), expected('https://api.test'));
  process.env.VERCEL_ENV = 'preview';
  assert.deepEqual(await routes(), []);
});

test('only the local dev server can proxy account requests over HTTP', async (t) => {
  const api = 'http://localhost:3001';
  t.mock.property(process, 'env', { NODE_ENV: 'development', ACCOUNT_API_ORIGIN: api });
  const routes = config.rewrites!;
  assert.deepEqual(await routes(), expected('http://127.0.0.1:3001'));
  for (const value of [
    'http://api.test',
    api + '/path',
    'http://localhost:3002',
    'http://user@localhost:3001',
  ]) {
    process.env.ACCOUNT_API_ORIGIN = value;
    assert.deepEqual(await routes(), []);
  }
  process.env.ACCOUNT_API_ORIGIN = api;
  process.env.VERCEL_ENV = 'preview';
  assert.deepEqual(await routes(), []);
  process.env.VERCEL_ENV = 'production';
  assert.deepEqual(await routes(), []);
  process.env = { NODE_ENV: 'production', ACCOUNT_API_ORIGIN: api };
  assert.deepEqual(await routes(), []);
});
