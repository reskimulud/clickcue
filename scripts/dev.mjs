import { spawnSync } from 'node:child_process';
import concurrently from 'concurrently';

const http = process.argv.includes('--http');
const site = http ? 'http://localhost:3000' : 'https://localhost:3443';
const api = http ? 'http://localhost:3001' : 'https://localhost:3444';

if (!http && spawnSync('caddy', ['version'], { stdio: 'ignore' }).status !== 0) {
  console.error('Install Caddy 2 on PATH (see docs/local-development.md) or run npm run dev:http.');
  process.exit(1);
}

const commands = [
  {
    name: 'web',
    prefixColor: 'cyan',
    command: 'npm run dev:web',
    env: {
      NEXT_PUBLIC_SITE_URL: site,
      NEXT_PUBLIC_API_URL: api,
      // Next proxies /account over TLS. Trust the local CA installed by caddy trust.
      ...(http ? { ACCOUNT_API_ORIGIN: '' } : { NODE_USE_SYSTEM_CA: '1' }),
    },
  },
  {
    name: 'api',
    prefixColor: 'green',
    command: 'npm run dev:api',
    env: { PORT: '3001', WEB_ORIGIN: site, ...(http && { ACCOUNT_ORIGIN: '' }) },
  },
];

if (!http) {
  commands.push({
    name: 'caddy',
    prefixColor: 'yellow',
    command: 'caddy run --config Caddyfile.local --adapter caddyfile',
  });
}

console.log(`Studio ${site}/studio · API ${api}/health`);
const { result } = concurrently(commands, { prefix: 'name', killOthersOn: ['failure', 'success'] });
result.catch(() => {
  process.exitCode = 1;
});
