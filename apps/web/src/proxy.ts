import { NextResponse, type NextRequest } from 'next/server';
import { stagingApi, stagingWebEnabled, stagingWeb } from '../../api/src/contracts/staging';

export const config = {
  matcher: [
    '/account/:path*',
    '/mcp',
    '/.well-known/oauth-protected-resource/mcp',
    '/.well-known/oauth-authorization-server/account',
  ],
};

function upstreamHeaders(request: Request, path: string, secret: string) {
  const headers = new Headers({ 'x-vercel-protection-bypass': secret });
  for (const [name, value] of request.headers) {
    if (
      ['accept', 'content-type', 'origin', 'x-clickcue-account', 'x-clickcue-share'].includes(
        name,
      ) ||
      (path === '/mcp' && (name === 'authorization' || name.startsWith('mcp-')))
    )
      headers.set(name, value);
  }
  // Never forward Vercel sign-in cookies or identify the reader of a shared link.
  if (path.startsWith('/account/') && !path.startsWith('/account/shared')) {
    const cookies = request.headers
      .get('cookie')
      ?.split(/;\s*/)
      .filter((part) => /^(?:__Secure-|__Host-)?better-auth\./.test(part))
      .join('; ');
    if (cookies) headers.set('cookie', cookies);
  }
  return headers;
}

export async function proxy(request: NextRequest) {
  if (process.env.VERCEL_ENV !== 'preview') return NextResponse.next();
  const secret = process.env.STAGING_API_BYPASS;
  if (
    !secret ||
    !stagingWebEnabled(process.env) ||
    request.headers.get('host') !== new URL(stagingWeb).host ||
    !['GET', 'POST'].includes(request.method)
  )
    return new Response(null, { status: 404 });

  // Keep the token on the server. Never follow redirects with it, including OAuth redirects.
  const { pathname, search } = request.nextUrl;
  if (!pathname.startsWith('/account/') && !config.matcher.includes(pathname))
    return new Response(null, { status: 404 });
  const target = new URL(stagingApi);
  target.pathname = pathname;
  target.search = search;
  const result = await fetch(target, {
    method: request.method,
    headers: upstreamHeaders(request, pathname, secret),
    body: request.method === 'POST' ? await request.arrayBuffer() : undefined,
    redirect: 'manual',
    cache: 'no-store',
    signal: request.signal,
  });

  const headers = new Headers({ 'cache-control': 'private, no-store' });
  for (const name of [
    'content-type',
    'www-authenticate',
    'retry-after',
    'allow',
    'mcp-protocol-version',
  ]) {
    const value = result.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Next Proxy requires an absolute redirect. Only Studio may receive the callback.
  const location = result.headers.get('location');
  if (location) {
    const redirect = URL.parse(location, stagingWeb);
    if (redirect?.origin !== stagingWeb) return new Response(null, { status: 502, headers });
    headers.set('location', redirect.href);
  }
  for (const cookie of result.headers.getSetCookie()) {
    if (/^(?:__Secure-|__Host-)?better-auth\./.test(cookie)) headers.append('set-cookie', cookie);
  }
  return new Response(result.body, { status: result.status, headers });
}
