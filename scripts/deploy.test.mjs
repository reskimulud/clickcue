import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { release } from './deploy.mjs';

const staging = (step) => release('staging', step);

const env = {
  GITHUB_REPOSITORY: 'reskimulud/clickcue',
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REF: 'refs/heads/development',
  GITHUB_SHA: 'a'.repeat(40),
  VERCEL_TOKEN: 'synthetic',
};

test('staging requires a development push and both release branches skip Vercel Git builds', async (t) => {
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
    await assert.rejects(staging('deploy'), /development push|repository or commit/);
  }
  for (const app of ['web', 'api']) {
    const file = new URL(`../apps/${app}/vercel.json`, import.meta.url);
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).git.deploymentEnabled, {
      development: false,
      main: false,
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

const productionEnv = {
  ...env,
  GITHUB_REF: 'refs/heads/main',
};
const merged = {
  merged_at: '2027-01-01T08:06:26Z',
  merge_commit_sha: env.GITHUB_SHA,
  head: { ref: 'development', repo: { full_name: env.GITHUB_REPOSITORY } },
  base: { ref: 'main', repo: { full_name: env.GITHUB_REPOSITORY } },
};
const production = () => release('production', 'deploy');

test('only a main push with an exact upstream merge can authorize production', async (t) => {
  t.mock.property(process, 'env', { ...productionEnv });
  t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected deployment'));
  const verify = (prs) => release('production', 'verify', prs);
  await verify([{ ...merged, merged_at: null }, merged]);
  await assert.rejects(verify([]), /merged development to main/);
  for (const change of [
    { merged_at: null },
    { merge_commit_sha: 'b'.repeat(40) },
    { head: { ...merged.head, ref: 'topic' } },
    { head: { ref: 'development', repo: { full_name: 'fork/clickcue' } } },
    { base: { ...merged.base, ref: 'development' } },
    { base: { ref: 'main', repo: { full_name: 'fork/clickcue' } } },
  ]) {
    await assert.rejects(verify([{ ...merged, ...change }]), /merged development to main/);
  }
  for (const change of [
    { GITHUB_EVENT_NAME: 'pull_request' },
    { GITHUB_EVENT_NAME: 'workflow_dispatch' },
    { GITHUB_REF: 'refs/heads/development' },
    { GITHUB_REF: 'refs/pull/116/merge' },
    { GITHUB_REF: 'refs/tags/main' },
  ]) {
    process.env = { ...productionEnv, ...change, VERIFIED_MERGE_SHA: env.GITHUB_SHA };
    await assert.rejects(verify([merged]), /main push/);
    await assert.rejects(production(), /main push/);
  }
});

test('production steps reject a missing or stale verification before using secrets', async (t) => {
  t.mock.property(process, 'env', { ...productionEnv });
  t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected deployment'));
  for (const step of ['check', 'database', 'deploy']) {
    process.env = { ...productionEnv };
    await assert.rejects(release('production', step), /Unverified production commit/);
    process.env.VERIFIED_MERGE_SHA = 'b'.repeat(40);
    await assert.rejects(release('production', step), /Unverified production commit/);
  }
});

test('production pins main and waits for the production API before Studio', async (t) => {
  t.mock.property(process, 'env', { ...productionEnv, VERIFIED_MERGE_SHA: env.GITHUB_SHA });
  const calls = [];
  let deployment;
  let target = 'production';
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    if (options.method === 'POST') {
      deployment = JSON.parse(options.body);
      assert.equal(deployment.target, 'production');
      assert.equal(deployment.gitSource.ref, 'main');
      assert.equal(deployment.gitSource.sha, env.GITHUB_SHA);
      calls.push(deployment.name);
      return Response.json({ id: 'dpl_fixture' });
    }
    calls.push('poll');
    return Response.json({
      target,
      projectId: deployment.project,
      readyState: 'READY',
      gitSource: deployment.gitSource,
    });
  });
  await production();
  assert.deepEqual(calls, ['clickcue-api', 'poll', 'clickcue', 'poll']);
  calls.length = 0;
  target = null;
  await assert.rejects(production(), /Unexpected Vercel target/);
  assert.deepEqual(calls, ['clickcue-api', 'poll']);
});
