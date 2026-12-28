import { cimd, type CimdOptions } from '@better-auth/cimd';
import { mcp } from '@better-auth/mcp';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { jwt } from 'better-auth/plugins';
import { ACCESS_HOURS, assistants, DRAFT_SCOPE, READ_SCOPE } from './assistants';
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
  /**
   * Turns on access for AI assistants. Production passes the function from
   * `@better-auth/cimd/node`, which refuses private network addresses.
   */
  assistants?: Pick<CimdOptions, 'fetchClientMetadataResource'>;
};

export const assistantResource = (baseURL: string) => `${baseURL}/mcp`;

/** Sign-in for assistants. Without the setting, none of this exists. */
function assistantPlugins({ baseURL, assistants: settings }: AccountSettings) {
  if (!settings) return [];
  return [
    assistants(),
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      resource: assistantResource(baseURL),
      loginPage: '/assistant/connect',
      consentPage: '/assistant/connect',
      // No email, and no token that outlives the choice of the musician.
      scopes: [READ_SCOPE, DRAFT_SCOPE],
      grantTypes: ['authorization_code'],
      accessTokenExpiresIn: ACCESS_HOURS * 60 * MINUTE,
      // Assistants identify themselves by their own address. Nobody registers one here.
      clientPrivileges: () => Promise.resolve(false),
    }),
    cimd({ ...settings, metadataProfile: 'mcp-2026-07-28' }),
  ];
}

// ClickCue never calls Google on behalf of a user, so it has no use for these.
const withoutTokens = <T extends object>(account: T) =>
  Promise.resolve({
    data: { ...account, accessToken: null, refreshToken: null, idToken: null },
  });

export function accountOptions(settings: AccountSettings) {
  const { database, baseURL, secret, google } = settings;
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
    // The library asks for this next to `jwt`. A browser session is no access token.
    disabledPaths: ['/token'],
    plugins: [cloudProjects(), ...assistantPlugins(settings)],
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

export type Accounts = Awaited<ReturnType<typeof createAccounts>>;
