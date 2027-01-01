import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { AccountDatabase } from './account-database.js';
import type { GoogleSignInDto } from './account.dto.js';
import type { AccountSession } from './account.model.js';
import { accountOrigin, googleAuth, type GoogleAuth } from './google.js';

@Injectable()
export class AccountService {
  private provider?: GoogleAuth;

  constructor(@Inject(AccountDatabase) private readonly store: AccountDatabase) {}

  get origin() {
    const origin = accountOrigin();
    if (!origin) throw new NotFoundException();
    return origin;
  }

  private get auth() {
    return (this.provider ??= googleAuth(this.origin, this.store.required));
  }

  private async post(
    path: string,
    cookie: string,
    input: { provider: 'google'; callbackURL: string } | Record<string, never>,
  ) {
    const origin = this.origin;
    const response = await this.auth.handler(
      new Request(origin + '/account/' + path, {
        method: 'POST',
        headers: { origin, cookie, 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
    if (response.status >= 500)
      throw new ServiceUnavailableException({ code: 'ACCOUNT_UNAVAILABLE' });
    return {
      status: response.status,
      cookies: response.headers.getSetCookie(),
      body: await response.json(),
    };
  }

  async signIn(
    cookie: string,
    input: GoogleSignInDto | { provider: 'google'; callbackURL: `/assistant/connect?${string}` },
  ) {
    const result = await this.post('sign-in/social', cookie, input);
    if (result.status >= 400)
      throw new ServiceUnavailableException({ code: 'ACCOUNT_UNAVAILABLE' });
    return result;
  }

  async callback(cookie: string, query: string) {
    const origin = this.origin;
    const response = await this.auth.handler(
      new Request(origin + '/account/callback/google' + query, { headers: { cookie } }),
    );
    const cookies = response.headers.getSetCookie();
    const location = response.headers.get('location');
    if (location === '/studio' || location === origin + '/studio')
      return { cookies, url: '/studio' };
    if (location) {
      const target = new URL(location, origin);
      if (
        target.origin === origin &&
        target.pathname === '/assistant/connect' &&
        target.searchParams.has('sig')
      )
        return { cookies, url: target.pathname + target.search };
    }
    const cancelled =
      location && new URL(location, origin).searchParams.get('error') === 'access_denied';
    return { cookies, url: cancelled ? '/studio?account=cancelled' : '/studio?account=error' };
  }

  async session(cookie: string): Promise<AccountSession | null> {
    const current = await this.auth.api.getSession({ headers: new Headers({ cookie }) });
    if (!current) return null;
    const { id, email } = current.user;
    return { id: current.session.id, user: { id, email } };
  }

  async requireOwner(cookie: string, expected: string | undefined) {
    const session = await this.session(cookie);
    if (!session) throw new UnauthorizedException({ code: 'UNAUTHORIZED' });
    if (session.user.id !== expected) throw new ConflictException({ code: 'ACCOUNT_CHANGED' });
    return session;
  }

  async signOut(session: AccountSession) {
    // Better Auth's signOut clears the cookie even if its database delete failed.
    await this.store.required.client.session.deleteMany({
      where: { id: session.id, userId: session.user.id },
    });
    return (await this.auth.$context).authCookies.sessionToken;
  }

  revokeOtherSessions(cookie: string) {
    return this.post('revoke-other-sessions', cookie, {});
  }

  deleteUser(cookie: string) {
    return this.post('delete-user', cookie, {});
  }
}
