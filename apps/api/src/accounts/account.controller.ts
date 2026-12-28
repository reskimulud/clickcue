import { All, Controller, Get, Inject, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AccountDatabase } from './account-database.js';
import { accountOrigin, googleAuth, type GoogleAuth } from './google.js';
import { allowed, cleanup, cronAuthorized } from './maintenance.js';
import { projectRequest } from './projects.js';

const writes = [
  '/sign-in/social',
  '/sign-out',
  '/revoke-other-sessions',
  '/delete-user',
  '/projects',
];
const reads = ['/callback/google', '/get-session', '/projects'];

function requestError(req: FastifyRequest, path: string, origin: string) {
  const post = req.method === 'POST';
  const read = reads.includes(path) || /^\/projects\/[\w-]{1,128}$/.test(path);
  if (post ? !writes.includes(path) : req.method !== 'GET' || !read) return 404;
  if ((post || req.headers.origin) && req.headers.origin !== origin) return 403;
  if (post && req.headers['content-type']?.split(';')[0] !== 'application/json') return 415;
}

function forwardCookies(reply: FastifyReply, response: Response) {
  const cookies = response.headers.getSetCookie();
  if (cookies.length) reply.header('set-cookie', cookies);
}

async function googleRequest(
  auth: GoogleAuth,
  req: FastifyRequest,
  reply: FastifyReply,
  headers: Headers,
  url: string,
  origin: string,
) {
  if (req.method === 'GET') {
    const query = new URL(req.url, origin).search;
    const response = await auth.handler(new Request(url + query, { headers }));
    forwardCookies(reply, response);
    const location = response.headers.get('location');
    if (location === '/studio' || location === origin + '/studio')
      return reply.code(302).redirect('/studio');
    const cancelled =
      location && new URL(location, origin).searchParams.get('error') === 'access_denied';
    return reply
      .code(302)
      .redirect(cancelled ? '/studio?account=cancelled' : '/studio?account=error');
  }

  const input = req.body as { provider?: string; callbackURL?: string } | null;
  if (input?.provider !== 'google' || input.callbackURL !== '/studio')
    return reply.code(403).send({ code: 'INVALID_SIGN_IN' });
  // Never pass through client-supplied scopes, tokens or alternate redirect URLs.
  const body = JSON.stringify({ provider: 'google', callbackURL: '/studio' });
  const response = await auth.handler(new Request(url, { method: 'POST', headers, body }));
  if (!response.ok) return reply.code(503).send({ code: 'ACCOUNT_UNAVAILABLE' });
  forwardCookies(reply, response);
  return reply.send(await response.json());
}

@Controller()
export class AccountController {
  private auth?: GoogleAuth;

  constructor(@Inject(AccountDatabase) private readonly store: AccountDatabase) {}

  @Get('internal/account-cleanup')
  async expire(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    reply.header('cache-control', 'private, no-store');
    if (!cronAuthorized(req.headers.authorization)) return reply.code(404).send();
    const store = this.store.options;
    if (!store) return reply.code(204).send();
    try {
      await cleanup(store.client);
      return reply.code(204).send();
    } catch {
      return reply.code(503).send();
    }
  }

  @All('account/*')
  async account(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    reply.header('cache-control', 'private, no-store').header('referrer-policy', 'no-referrer');
    const origin = accountOrigin();
    const store = this.store.options;
    if (!origin || !store) return reply.code(404).send();
    const [pathname] = req.url.split('?');
    const path = pathname.slice('/account'.length);
    const post = req.method === 'POST';
    const error = requestError(req, path, origin);
    if (error) return reply.code(error).send();

    try {
      if (!(await allowed(store.client, store.secret, req.ip)))
        return reply.header('retry-after', '60').code(429).send({ code: 'RATE_LIMIT' });

      const auth = (this.auth ??= googleAuth(origin, store));
      const headers = new Headers({ cookie: req.headers.cookie ?? '' });
      if (post) {
        headers.set('origin', origin);
        headers.set('content-type', 'application/json');
      }
      const url = origin + '/account' + path;
      if (path === '/callback/google' || path === '/sign-in/social')
        return await googleRequest(auth, req, reply, headers, url, origin);

      const session = await auth.api.getSession({ headers });
      if (path === '/get-session') {
        const user = session && { id: session.user.id, email: session.user.email };
        return reply.type('application/json').send(user ? { user } : 'null');
      }
      if (!session) return reply.code(401).send({ code: 'UNAUTHORIZED' });
      const userId = session.user.id;
      if (req.headers['x-clickcue-account'] !== userId)
        return reply.code(409).send({ code: 'ACCOUNT_CHANGED' });
      if (path.startsWith('/projects'))
        return await projectRequest(store.client, userId, path, req.method, req.body, reply);

      if (path === '/sign-out') {
        // Better Auth's signOut clears the cookie even if its database delete failed.
        await store.client.session.deleteMany({ where: { id: session.session.id, userId } });
        const { name } = (await auth.$context).authCookies.sessionToken;
        reply.header('set-cookie', `${name}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`);
        return reply.send({ success: true });
      }
      // Only delete-user and revoke-other-sessions reach this point.
      const response = await auth.handler(
        new Request(url, { method: 'POST', headers, body: '{}' }),
      );
      if (response.status >= 500) return reply.code(503).send({ code: 'ACCOUNT_UNAVAILABLE' });
      forwardCookies(reply, response);
      return reply.code(response.status).send(await response.json());
    } catch {
      // Do not log the OAuth code, session cookie or database error details.
      return reply.code(503).send({ code: 'ACCOUNT_UNAVAILABLE' });
    }
  }
}
