import { spawnSync } from 'node:child_process';
import concurrently from 'concurrently';
import { prepareLocalApi } from '../apps/api/dev.ts';

const https = process.argv.includes('--https');
const site = https ? 'https://localhost:3443' : 'http://localhost:3000';
const api = https ? 'https://localhost:3444' : 'http://localhost:3001';

if (https && spawnSync('caddy', ['version'], { stdio: 'ignore' }).status !== 0) {
  console.error('Install Caddy 2 on PATH (see docs/local-development.md) or run npm run dev.');
  process.exit(1);
}

const accounts = prepareLocalApi();
const commands = [
  {
    name: 'web',
    prefixColor: 'cyan',
    command: 'node apps/api/wait-for-api.ts && npm run dev:web',
    env: {
      NODE_ENV: 'development',
      ACCOUNT_API_ORIGIN: accounts ? api : '',
      STUDIO_MCP: accounts && accounts.mcp ? 'true' : 'false',
      STUDIO_SHARING: accounts && accounts.sharing ? 'true' : 'false',
      STUDIO_SYNC: accounts && accounts.sync ? 'true' : 'false',
      NEXT_PUBLIC_SITE_URL: site,
      NEXT_PUBLIC_API_URL: api,
      // Next proxies /account over TLS. Trust the local CA installed by caddy trust.
      ...(https && { NODE_USE_SYSTEM_CA: '1' }),
    },
  },
  {
    name: 'api',
    prefixColor: 'green',
    command: 'npm run dev:api',
    env: {
      NODE_ENV: 'development',
      PORT: '3001',
      WEB_ORIGIN: site,
      ACCOUNT_ORIGIN: accounts ? site : '',
    },
  },
];

if (https) {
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
