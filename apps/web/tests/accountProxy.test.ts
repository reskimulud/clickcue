import assert from 'node:assert/strict';
import test from 'node:test';
import config from '../next.config';

test('account requests only proxy to the configured HTTPS origin outside previews', async (t) => {
  t.mock.property(process, 'env', { NODE_ENV: 'test' });
  const routes = config.rewrites!;
  for (const value of ['', 'http://api.test', 'https://a:b@api.test', 'https://api.test/path']) {
    process.env.ACCOUNT_API_ORIGIN = value;
    assert.deepEqual(await routes(), []);
  }
  process.env.ACCOUNT_API_ORIGIN = 'https://api.test/';
  assert.deepEqual(await routes(), [
    { source: '/account/:path*', destination: 'https://api.test/account/:path*' },
  ]);
  process.env.VERCEL_ENV = 'preview';
  assert.deepEqual(await routes(), []);
});
