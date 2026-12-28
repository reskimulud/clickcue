import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  async rewrites() {
    const api = URL.parse(process.env.ACCOUNT_API_ORIGIN?.trim() ?? '');
    if (
      process.env.VERCEL_ENV === 'preview' ||
      api?.protocol !== 'https:' ||
      api.href !== api.origin + '/'
    )
      return [];
    return [{ source: '/account/:path*', destination: api.origin + '/account/:path*' }];
  },
  // Docker build sets NEXT_OUTPUT=standalone; Vercel deploys normally.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  outputFileTracingRoot: path.join(__dirname, '../..'),
};

export default nextConfig;
