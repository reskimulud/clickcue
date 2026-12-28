import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { TestContext } from 'node:test';
import { createAccounts } from '../src/accounts';
import { fakeGoogle, googleClient } from './google';

export const origin = 'https://clickcue.test';

export async function startAccounts(t: TestContext) {
  t.mock.method(globalThis, 'fetch', fakeGoogle);
  const database = new DatabaseSync(':memory:');
  const secret = randomBytes(32).toString('hex');
  const auth = await createAccounts({ database, baseURL: origin, secret, google: googleClient });
  const rows = (table: string) => database.prepare(`select * from "${table}"`).all();
  return { database, rows, browser: () => new Browser(auth.handler) };
}

/** Keeps cookies between requests the way one browser profile does. */
export class Browser {
  cookies = new Map<string, string>();

  constructor(private readonly handler: (request: Request) => Promise<Response>) {}

  async send(method: string, path: string, body?: unknown, from = origin): Promise<Response> {
    const headers = new Headers({
      cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '),
      'user-agent': 'private-user-agent',
      'x-forwarded-for': '203.0.113.7',
    });
    if (method !== 'GET') {
      headers.set('origin', from);
      headers.set('content-type', 'application/json');
    }
    const response = await this.handler(
      new Request(`${origin}/account${path}`, {
        method,
        headers,
        body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
      }),
    );
    for (const cookie of response.headers.getSetCookie()) {
      const [pair, ...attributes] = cookie.split('; ');
      const split = pair.indexOf('=');
      const name = pair.slice(0, split);
      if (attributes.includes('Max-Age=0')) this.cookies.delete(name);
      else this.cookies.set(name, pair.slice(split + 1));
    }
    return response;
  }

  /** Follows the same redirects as a visitor who picks an account at Google. */
  async signIn(identity: string): Promise<Response> {
    const start = await this.send('POST', '/sign-in/social', {
      provider: 'google',
      callbackURL: '/studio',
    });
    const { url } = (await start.json()) as { url: string };
    const state = new URL(url).searchParams.get('state')!;
    return this.send('GET', `/callback/google?code=${identity}&state=${state}`);
  }

  async email(): Promise<string | undefined> {
    const session = (await (await this.send('GET', '/get-session')).json()) as {
      user: { email: string };
    } | null;
    return session?.user.email;
  }

  async createProject(localId: string): Promise<string> {
    const response = await this.send('POST', '/projects', { localId });
    return ((await response.json()) as { id: string }).id;
  }

  async projects(): Promise<unknown> {
    return (await this.send('GET', '/projects')).json();
  }
}
