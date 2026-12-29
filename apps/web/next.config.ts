import path from 'node:path';
import type { NextConfig } from 'next';

function accountApiOrigin() {
  const api = URL.parse(process.env.ACCOUNT_API_ORIGIN?.trim() ?? '');
  if (
    process.env.NODE_ENV === 'development' &&
    !process.env.VERCEL_ENV &&
    !process.env.VERCEL &&
    api?.href === 'http://localhost:3001/'
  )
    return api.origin;
  if (
    process.env.VERCEL_ENV !== 'preview' &&
    api?.protocol === 'https:' &&
    api.href === api.origin + '/'
  )
    return api.origin;
}

const nextConfig: NextConfig = {
  // Inline only the switch in the static Studio bundle. Identity stays client-side.
  env: {
    CLICKCUE_ACCOUNTS: accountApiOrigin() ? 'on' : 'off',
    CLICKCUE_SHARING: accountApiOrigin() && process.env.STUDIO_SHARING === 'true' ? 'on' : 'off',
    CLICKCUE_SYNC: accountApiOrigin() && process.env.STUDIO_SYNC === 'true' ? 'on' : 'off',
  },
  async headers() {
    return [
      {
        source: '/shared',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
  async rewrites() {
    const origin = accountApiOrigin();
    if (!origin) return [];
    return [
      '/account/:path*',
      '/mcp',
      '/.well-known/oauth-protected-resource/mcp',
      '/.well-known/oauth-authorization-server/account',
    ].map((source) => ({ source, destination: origin + source }));
  },
  // Docker build sets NEXT_OUTPUT=standalone; Vercel deploys normally.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  outputFileTracingRoot: path.join(__dirname, '../..'),
};

export default nextConfig;
