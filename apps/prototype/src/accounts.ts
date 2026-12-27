import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { cloudProjects } from './projects';

const MINUTE = 60;
const DAY = 24 * 60 * MINUTE;

export type AccountSettings = {
  /** An in-memory SQLite database here, a PostgreSQL pool in production. */
  database: BetterAuthOptions['database'];
  /** The web origin, so the session cookie is first-party for Studio. */
  baseURL: string;
  secret: string;
  google: { clientId: string; clientSecret: string };
};

// ClickCue never calls Google on behalf of a user, so it has no use for these.
const withoutTokens = <T extends object>(account: T) =>
  Promise.resolve({
    data: { ...account, accessToken: null, refreshToken: null, idToken: null },
  });

export function accountOptions({ database, baseURL, secret, google }: AccountSettings) {
  return {
    database,
    baseURL,
    basePath: '/account',
    secret,
    telemetry: { enabled: false },
    socialProviders: {
      google: {
        ...google,
        // Ask for the address only. The name and photo have no purpose yet.
        disableDefaultScope: true,
        scope: ['openid', 'email'],
        prompt: 'select_account',
        mapProfileToUser: () => ({ name: '', image: undefined }),
      },
    },
    session: {
      // A fixed lifetime. Local rehearsal never needs a session.
      expiresIn: 30 * DAY,
      disableSessionRefresh: true,
      // Deleting an account needs a recent sign-in.
      freshAge: 10 * MINUTE,
    },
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
    plugins: [cloudProjects()],
  } satisfies BetterAuthOptions;
}

export async function createAccounts(settings: AccountSettings) {
  const options = accountOptions(settings);
  const { runMigrations } = await getMigrations(options);
  await runMigrations();
  const auth = betterAuth(options);
  // Without a transaction, a failed save could make a version current that was
  // never stored. A database given as `{ dialect, type }` leaves them off.
  const { adapter } = await auth.$context;
  if (!adapter.options?.adapterConfig.transaction)
    throw new Error('Turn on transactions for the account database.');
  return auth;
}
