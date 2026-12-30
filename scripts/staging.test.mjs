import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { staging } from './staging.mjs';

const env = {
  GITHUB_REPOSITORY: 'reskimulud/clickcue',
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REF: 'refs/heads/development',
  GITHUB_SHA: 'a'.repeat(40),
  VERCEL_TOKEN: 'synthetic',
};

test('only development pushes may release, and only development skips Vercel Git builds', async (t) => {
  t.mock.property(process, 'env', { ...env });
  t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected deployment'));
  for (const change of [
    { GITHUB_REF: 'refs/heads/main' },
    { GITHUB_REF: 'refs/tags/development' },
    { GITHUB_EVENT_NAME: 'pull_request' },
    { GITHUB_EVENT_NAME: 'workflow_dispatch' },
    { GITHUB_REPOSITORY: 'someone/clickcue' },
    { GITHUB_SHA: '' },
  ]) {
    process.env = { ...env, ...change };
    await assert.rejects(staging('deploy'), /development push/);
  }
  for (const app of ['web', 'api']) {
    const file = new URL(`../apps/${app}/vercel.json`, import.meta.url);
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).git.deploymentEnabled, {
      development: false,
    });
  }
});

test('reject missing secrets, pool URLs and a production branch mismatch before migration', async (t) => {
  t.mock.property(process, 'env', { ...env, VERCEL_TOKEN: '' });
  await assert.rejects(staging('check'), /VERCEL_TOKEN/);
  for (const url of [
    '',
    'prisma+postgres://example.test',
    'postgres://pooled.db.prisma.io/postgres',
    'postgres://db-pooler.example.test/stage',
    'postgresql://example.test/stage?pgbouncer=true',
  ]) {
    process.env.DATABASE_URL = url;
    await assert.rejects(staging('database'), /direct staging/);
  }
  process.env.DATABASE_URL = 'postgresql://db.example.test/stage?sslmode=require';
  await staging('database');
  process.env.VERCEL_TOKEN = 'synthetic';
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      name: 'clickcue-api',
      link: { org: 'reskimulud', repo: 'clickcue', productionBranch: 'development' },
    }),
  );
  await assert.rejects(staging('check'), /Git settings/);
});

test('deploy exactly the verified commit, wait for the API, and stop on a failed or wrong deployment', async (t) => {
  t.mock.property(process, 'env', { ...env });
  const calls = [];
  let projectId;
  let override;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url);
    assert.equal(path.origin, 'https://api.vercel.com');
    assert.equal(options.redirect, 'error');
    if (options.method === 'POST') {
      const body = JSON.parse(options.body);
      assert.equal(body.target, undefined);
      assert.deepEqual(body.gitSource, {
        type: 'github',
        org: 'reskimulud',
        repo: 'clickcue',
        ref: 'development',
        sha: env.GITHUB_SHA,
      });
      calls.push(body.name);
      projectId = body.project;
      return Response.json({ id: 'dpl_fixture' });
    }
    calls.push('poll');
    return Response.json({
      projectId,
      readyState: 'READY',
      target: null,
      meta: { githubCommitSha: env.GITHUB_SHA, githubCommitRef: 'development' },
      ...override,
    });
  });
  await staging('deploy');
  assert.deepEqual(calls, ['clickcue-api', 'poll', 'clickcue', 'poll']);
  for (override of [
    { readyState: 'ERROR' },
    { target: 'production' },
    { meta: {} },
    { projectId: 'wrong' },
  ]) {
    calls.length = 0;
    await assert.rejects(staging('deploy'), /failed|Unexpected/);
    assert.deepEqual(calls, ['clickcue-api', 'poll']);
  }
});
