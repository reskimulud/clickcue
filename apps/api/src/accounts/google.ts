import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import type { AccountDatabase } from './account-database.js';

function isLocalStudio(origin: string | undefined) {
  return (
    process.env.NODE_ENV === 'development' &&
    !process.env.VERCEL_ENV &&
    !process.env.VERCEL &&
    origin === 'http://localhost:3000'
  );
}

export function accountOrigin() {
  const url = URL.parse(process.env.ACCOUNT_ORIGIN?.trim() ?? '');
  if (!url || url.href !== url.origin + '/') return;
  if (url.protocol === 'https:' || isLocalStudio(url.origin)) return url.origin;
}

type Settings = NonNullable<AccountDatabase['options']>;

const withoutTokens = <T extends object>(account: T) =>
  Promise.resolve({
    data: { ...account, accessToken: null, refreshToken: null, idToken: null },
  });

export function googleAuth(
  baseURL: string,
  { database, google, secret }: Settings,
  plugins: BetterAuthPlugin[] = [],
) {
  return betterAuth({
    baseURL,
    basePath: '/account',
    secret,
    database,
    plugins,
    disabledPaths: ['/token'],
    // Propagate unexpected provider errors to the redacting Nest exception filter.
    onAPIError: { throw: true },
    telemetry: { enabled: false },
    logger: { disabled: true },
    // The API applies one shared PostgreSQL limit across all account endpoints.
    rateLimit: { enabled: false },
    advanced: {
      useSecureCookies: !isLocalStudio(baseURL),
      ipAddress: { disableIpTracking: true },
    },
    socialProviders: {
      google: {
        ...google,
        disableDefaultScope: true,
        scope: ['openid', 'email'],
        prompt: 'select_account',
        includeGrantedScopes: false,
        mapProfileToUser: () => ({ name: '', image: undefined }),
      },
    },
    session: { expiresIn: 30 * 86400, disableSessionRefresh: true, freshAge: 600 },
    user: { deleteUser: { enabled: true } },
    databaseHooks: {
      session: {
        create: {
          before: (session) =>
            Promise.resolve({ data: { ...session, ipAddress: null, userAgent: null } }),
        },
      },
      account: { create: { before: withoutTokens }, update: { before: withoutTokens } },
    },
  });
}

export type GoogleAuth = ReturnType<typeof googleAuth>;
