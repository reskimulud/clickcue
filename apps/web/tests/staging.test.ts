import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { stagingApi, stagingWeb } from '../../api/src/contracts/staging';
import { cloudHost } from '../src/lib/cloudApi';
import { proxy } from '../src/proxy';

const env = {
  NODE_ENV: 'test' as const,
  VERCEL_ENV: 'preview',
  VERCEL_BRANCH_URL: new URL(stagingWeb).host,
  VERCEL_GIT_COMMIT_REF: 'development',
  NEXT_PUBLIC_SITE_URL: stagingWeb,
  ACCOUNT_API_ORIGIN: stagingApi,
  STAGING_API_BYPASS: 'fixture',
};

function request(path: string, host = env.VERCEL_BRANCH_URL) {
  return new NextRequest(stagingWeb + path, {
    headers: {
      host,
      cookie: '_vercel_jwt=private; __Secure-better-auth.session_token=user',
      'x-vercel-protection-bypass': 'untrusted',
      'x-clickcue-share': 'example',
    },
  });
}

test('the staging proxy cannot be used by a branch, deployment or host outside the pair', async (t) => {
  t.mock.property(process, 'env', { ...env });
  t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected upstream request'));
  for (const change of [
    { VERCEL_GIT_COMMIT_REF: 'another' },
    { VERCEL_BRANCH_URL: 'other.example.test' },
    { NEXT_PUBLIC_SITE_URL: 'https://studio.example.test' },
    { ACCOUNT_API_ORIGIN: 'https://api.example.test' },
    { STAGING_API_BYPASS: '' },
  ]) {
    process.env = { ...env, ...change };
    assert.equal((await proxy(request('/account/get-session'))).status, 404);
  }
  process.env = { ...env };
  assert.equal((await proxy(request('/account/get-session', 'wrong.example.test'))).status, 404);
  assert.equal((await proxy(request('/internal/account-cleanup'))).status, 404);
  process.env.VERCEL_ENV = 'production';
  assert.equal(
    (await proxy(request('/account/get-session'))).headers.get('x-middleware-next'),
    '1',
  );
});

test('OAuth cookies and redirects survive the server hop without forwarding Vercel credentials', async (t) => {
  t.mock.property(process, 'env', { ...env });
  const path = '/account/callback/google?code=fixture';
  t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    assert.equal(url.href, stagingApi + path);
    assert.equal(init.redirect, 'manual');
    assert.equal(init.cache, 'no-store');
    const headers = new Headers(init.headers);
    assert.equal(headers.get('cookie'), '__Secure-better-auth.session_token=user');
    assert.equal(headers.get('x-vercel-protection-bypass'), 'fixture');
    const upstream = new Headers({ location: '/studio', 'x-vercel-protection-bypass': 'fixture' });
    upstream.append('set-cookie', '_vercel_jwt=private');
    upstream.append('set-cookie', '__Secure-better-auth.session_token=value; Secure');
    upstream.append('set-cookie', '__Secure-better-auth.state=; Max-Age=0');
    return new Response(null, { status: 302, headers: upstream });
  });
  const result = await proxy(request(path));
  assert.equal(result.status, 302);
  assert.equal(result.headers.get('location'), stagingWeb + '/studio');
  assert.match(result.headers.get('cache-control')!, /no-store/);
  assert.equal(result.headers.has('x-vercel-protection-bypass'), false);
  assert.deepEqual(result.headers.getSetCookie(), [
    '__Secure-better-auth.session_token=value; Secure',
    '__Secure-better-auth.state=; Max-Age=0',
  ]);
});

test('protected share reads carry the share code without any user cookies', async (t) => {
  t.mock.property(process, 'env', { ...env, CLICKCUE_STAGING: 'on' });
  t.mock.method(globalThis, 'fetch', async (_url: URL, init: RequestInit) => {
    const headers = new Headers(init.headers);
    assert.equal(headers.has('cookie'), false);
    assert.equal(headers.get('x-clickcue-share'), 'example');
    return Response.json({});
  });
  assert.equal((await proxy(request('/account/shared'))).status, 200);
  assert.equal(cloudHost(new URL(stagingWeb)), true);
  assert.equal(cloudHost(new URL('https://other.example.test')), false);
  process.env.CLICKCUE_STAGING = 'off';
  assert.equal(cloudHost(new URL(stagingWeb)), false);
  assert.equal(cloudHost(new URL('http://localhost:3000')), true);
});
