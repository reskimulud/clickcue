import { setTimeout as delay } from 'node:timers/promises';

const team = 'team_CuAjZIcCO9MUnFbGcMxBa1Os';
const projects = [
  { name: 'clickcue-api', project: 'prj_VGTuIZRQrFcMYx38q7ikG2UYykaE' },
  { name: 'clickcue', project: 'prj_FxwIAUgIOIpFzDzONgDxgLuvOSKI' },
];

async function vercel(path, body) {
  const token = process.env.VERCEL_TOKEN;
  if (!token) throw new Error('Missing staging VERCEL_TOKEN');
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

async function deploy(project, sha) {
  // No target means Preview. Keep the branch for scoped env and pin its reviewed commit.
  const { id } = await vercel('v13/deployments', {
    ...project,
    gitSource: { type: 'github', org: 'reskimulud', repo: 'clickcue', ref: 'development', sha },
  });
  if (!id) throw new Error('Vercel did not return a deployment ID');
  for (let attempt = 0; attempt < 100; attempt++) {
    const result = await vercel('v13/deployments/' + encodeURIComponent(id));
    if (
      result.target === 'production' ||
      (result.projectId ?? result.project?.id) !== project.project
    )
      throw new Error('Unexpected Vercel target');
    if (result.readyState === 'READY') {
      if (
        (result.gitSource?.sha ?? result.meta?.githubCommitSha) !== sha ||
        (result.gitSource?.ref ?? result.meta?.githubCommitRef) !== 'development'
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

export async function staging(step) {
  const { GITHUB_REPOSITORY, GITHUB_EVENT_NAME, GITHUB_REF, GITHUB_SHA } = process.env;
  if (
    GITHUB_REPOSITORY !== 'reskimulud/clickcue' ||
    GITHUB_EVENT_NAME !== 'push' ||
    GITHUB_REF !== 'refs/heads/development' ||
    !/^[0-9a-f]{40}$/.test(GITHUB_SHA ?? '')
  )
    throw new Error('Expected a development push');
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
      throw new Error('Set DATABASE_URL to the direct staging PostgreSQL URL');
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
    } else if (step === 'deploy') await deploy(project, GITHUB_SHA);
    else throw new Error('Unknown staging step');
  }
}

if (import.meta.main) await staging(process.argv[2]);
