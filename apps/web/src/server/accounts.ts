import 'server-only';
import { Pool } from 'pg';

type Environment = Record<string, string | undefined>;

export function databaseUrl(env: Environment) {
  if (env.VERCEL_ENV === 'preview') return;
  const value = env.DATABASE_URL?.trim();
  if (!value || !URL.canParse(value)) return;
  const url = new URL(value);
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    url.pathname.length < 2
  )
    return;
  return value;
}

export function accountSettings(env: Environment) {
  const connectionString = databaseUrl(env);
  const secret = env.AUTH_SECRET?.trim();
  const clientId = env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  if (!connectionString || !secret || secret.length < 32 || !clientId || !clientSecret) return;
  return { connectionString, secret, google: { clientId, clientSecret } };
}

let pool: Pool | undefined;

/** Request-time only. Pass the pool itself to Better Auth to preserve transactions. */
export function accountDatabase() {
  const settings = accountSettings(process.env);
  if (!settings) return;
  const { connectionString, secret, google } = settings;
  if (!pool) {
    pool = new Pool({ connectionString, max: 5, connectionTimeoutMillis: 5000 });
    pool.on('error', () => console.error('Account database connection lost.'));
  }
  return { database: pool, secret, google };
}
