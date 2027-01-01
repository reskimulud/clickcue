import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { settings } from './src/accounts/account-settings.ts';

const file = new URL('./.env', import.meta.url);

// Never load API secrets into the launcher's environment or pass them to Next.js.
export function prepareLocalApi(
  env: NodeJS.ProcessEnv = { ...(existsSync(file) && parse(readFileSync(file))), ...process.env },
  migrate = (database: string) => {
    execSync('npm run db:migrate -w @clickcue/api', {
      stdio: 'inherit',
      env: { ...process.env, DATABASE_URL: database },
    });
  },
) {
  if (env.NODE_ENV === 'production' || env.VERCEL_ENV || env.VERCEL)
    throw new Error('Run the dev launcher only in a local development environment.');

  const database = env.DATABASE_URL?.trim();
  if (!database) return false;
  const url = URL.parse(database);
  if (
    !url ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.pathname.length < 2 ||
    [...url.searchParams.keys()].some((key) => key !== 'schema' && key !== 'sslmode')
  )
    throw new Error(
      'Use a local PostgreSQL DATABASE_URL in apps/api/.env. See docs/local-development.md.',
    );

  migrate(database);
  const accounts = Boolean(settings(env));
  if (!accounts)
    console.warn(
      'Accounts disabled. Check AUTH_SECRET and Google OAuth credentials in apps/api/.env.',
    );
  return (
    accounts && {
      sync: env.SYNC_ENABLED === 'true',
      sharing: env.SHARING_ENABLED === 'true',
      mcp: env.MCP_ENABLED === 'true',
    }
  );
}
