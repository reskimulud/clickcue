import { json } from 'node:stream/consumers';
import { setTimeout as delay } from 'node:timers/promises';

const team = 'team_CuAjZIcCO9MUnFbGcMxBa1Os';
const projects = [
  { name: 'clickcue-api', project: 'prj_VGTuIZRQrFcMYx38q7ikG2UYykaE' },
  { name: 'clickcue', project: 'prj_FxwIAUgIOIpFzDzONgDxgLuvOSKI' },
];

async function vercel(path, body) {
  const token = process.env.VERCEL_TOKEN;
  if (!token) throw new Error('Missing VERCEL_TOKEN');
  const response = await fetch(`https://api.vercel.com/${path}?teamId=${team}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
    redirect: 'error',
  });
  // Vercel responses can contain project settings. Never dump them to Actions logs.
  if (!response.ok) throw new Error(`Vercel ${path} returned HTTP ${response.status}`);
  return response.json();
}

async function deploy(project, sha, branch) {
  const production = branch === 'main';
  // No target means Preview. Keep the branch for scoped env and pin its reviewed commit.
  const { id } = await vercel('v13/deployments', {
    ...project,
    target: production ? 'production' : undefined,
    gitSource: { type: 'github', org: 'reskimulud', repo: 'clickcue', ref: branch, sha },
  });
  if (!id) throw new Error('Vercel did not return a deployment ID');
  for (let attempt = 0; attempt < 100; attempt++) {
    const result = await vercel('v13/deployments/' + encodeURIComponent(id));
    if (
      (production
        ? result.target !== 'production'
        : result.target != null && result.target !== 'preview') ||
      (result.projectId ?? result.project?.id) !== project.project
    )
      throw new Error('Unexpected Vercel target');
    if (result.readyState === 'READY') {
      if (
        (result.gitSource?.sha ?? result.meta?.githubCommitSha) !== sha ||
        (result.gitSource?.ref ?? result.meta?.githubCommitRef) !== branch
      )
        throw new Error('Unexpected deployment revision');
      console.log(`${project.name} ready at ${sha}`);
      return;
    }
    if (!['QUEUED', 'INITIALIZING', 'BUILDING', 'PENDING'].includes(result.readyState))
      throw new Error(`${project.name} deployment failed`);
    await delay(5000);
  }
  throw new Error(`${project.name} deployment timed out`);
}

function releaseBranch(environment, step, pullRequests) {
  const { GITHUB_REPOSITORY, GITHUB_EVENT_NAME, GITHUB_REF, GITHUB_SHA } = process.env;
  if (GITHUB_REPOSITORY !== 'reskimulud/clickcue' || !/^[0-9a-f]{40}$/.test(GITHUB_SHA ?? ''))
    throw new Error('Unexpected repository or commit');
  if (environment === 'staging') {
    if (GITHUB_EVENT_NAME !== 'push' || GITHUB_REF !== 'refs/heads/development')
      throw new Error('Expected a development push');
    return 'development';
  }
  if (
    environment !== 'production' ||
    GITHUB_EVENT_NAME !== 'push' ||
    GITHUB_REF !== 'refs/heads/main'
  )
    throw new Error('Expected a main push');
  if (step === 'verify') {
    const merged = pullRequests.some(
      (pr) =>
        pr.merged_at &&
        pr.merge_commit_sha === GITHUB_SHA &&
        pr.base?.ref === 'main' &&
        pr.base.repo?.full_name === GITHUB_REPOSITORY &&
        pr.head?.ref === 'development' &&
        pr.head.repo?.full_name === GITHUB_REPOSITORY,
    );
    if (!merged) throw new Error('Expected a merged development to main PR for this commit');
  } else if (process.env.VERIFIED_MERGE_SHA !== GITHUB_SHA) {
    throw new Error('Unverified production commit');
  }
  return 'main';
}

export async function release(environment, step, pullRequests) {
  const branch = releaseBranch(environment, step, pullRequests);
  if (step === 'verify') return;
  if (step === 'database') {
    const url = URL.parse(process.env.DATABASE_URL ?? '');
    if (
      !url ||
      !['postgres:', 'postgresql:'].includes(url.protocol) ||
      !url.hostname ||
      url.pathname.length < 2 ||
      url.searchParams.get('pgbouncer') === 'true' ||
      /(^|[.-])pool(er|ed)?([.-]|$)/i.test(url.hostname)
    )
      throw new Error(`Set DATABASE_URL to the direct ${environment} PostgreSQL URL`);
    return;
  }
  for (const project of projects) {
    if (step === 'check') {
      const info = await vercel('v9/projects/' + project.project);
      if (
        info.name !== project.name ||
        info.link?.productionBranch !== 'main' ||
        info.link.org !== 'reskimulud' ||
        info.link.repo !== 'clickcue'
      )
        throw new Error(`Check Git settings for ${project.name}`);
    } else if (step === 'deploy') await deploy(project, process.env.GITHUB_SHA, branch);
    else throw new Error('Unknown release step');
  }
}

if (import.meta.main) {
  const [, , environment, step] = process.argv;
  await release(environment, step, step === 'verify' ? await json(process.stdin) : undefined);
}
