import path from 'node:path';
import type { NextConfig } from 'next';

function accountApiOrigin() {
  const api = URL.parse(process.env.ACCOUNT_API_ORIGIN?.trim() ?? '');
  if (
    process.env.NODE_ENV === 'development' &&
    !process.env.VERCEL_ENV &&
    !process.env.VERCEL &&
    api?.href === 'http://localhost:3001/'
  ) {
    // Nest binds IPv4 loopback. The public Studio and OAuth URLs keep localhost.
    return 'http://127.0.0.1:3001';
  }
  if (
    process.env.VERCEL_ENV !== 'preview' &&
    api?.protocol === 'https:' &&
    api.href === api.origin + '/'
  )
    return api.origin;
}

const nextConfig: NextConfig = {
  // Signed OAuth requests must stay out of the dev server console.
  logging: { incomingRequests: { ignore: [/^\/assistant\/connect/, /^\/account\//] } },
  // Inline only the switch in the static Studio bundle. Identity stays client-side.
  env: {
    CLICKCUE_ACCOUNTS: accountApiOrigin() ? 'on' : 'off',
    CLICKCUE_SHARING: accountApiOrigin() && process.env.STUDIO_SHARING === 'true' ? 'on' : 'off',
    CLICKCUE_MCP:
      accountApiOrigin() && process.env.STUDIO_SYNC === 'true' && process.env.STUDIO_MCP === 'true'
        ? 'on'
        : 'off',
    CLICKCUE_SYNC: accountApiOrigin() && process.env.STUDIO_SYNC === 'true' ? 'on' : 'off',
  },
  async headers() {
    return [
      {
        source: '/assistant/connect',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      },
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
