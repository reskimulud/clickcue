export function settings(env: NodeJS.ProcessEnv) {
  if (env.VERCEL_ENV === 'preview') return;
  const connectionString = env.DATABASE_URL?.trim();
  const secret = env.AUTH_SECRET?.trim();
  const clientId = env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  if (!connectionString || !secret || secret.length < 32 || !clientId || !clientSecret) return;
  const url = URL.parse(connectionString);
  if (
    !url ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    url.pathname.length < 2
  )
    return;
  return { connectionString, secret, google: { clientId, clientSecret } };
}
