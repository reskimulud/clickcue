// The stable branch aliases are also the OAuth and cookie trust boundary.
export const stagingWeb = 'https://clickcue-git-development-reskimuluds-projects.vercel.app';
export const stagingApi = 'https://clickcue-api-git-development-reskimuluds-projects.vercel.app';

export function stagingDeployment(env: NodeJS.ProcessEnv, origin: string) {
  return (
    env.VERCEL_ENV === 'preview' &&
    env.VERCEL_GIT_COMMIT_REF === 'development' &&
    env.VERCEL_BRANCH_URL === new URL(origin).host
  );
}

export function stagingWebEnabled(env: NodeJS.ProcessEnv) {
  return (
    stagingDeployment(env, stagingWeb) &&
    env.NEXT_PUBLIC_SITE_URL === stagingWeb &&
    env.ACCOUNT_API_ORIGIN === stagingApi &&
    Boolean(env.STAGING_API_BYPASS)
  );
}
