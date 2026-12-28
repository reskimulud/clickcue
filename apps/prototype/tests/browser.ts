import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { TestContext } from 'node:test';
import { createDefaultProject, defaultCue } from '../../web/src/lib/types';
import { assistantResource, createAccounts, type AccountSettings } from '../src/accounts';
import { assistantHandler, type AssistantLog } from '../src/assistantTools';
import type { Speak } from '../src/speech';
import { SONG_SCHEMA } from '../src/songPayload';
import { fakeGoogle, googleClient } from './google';

export const origin = 'https://clickcue.test';

const silent: Speak = () => Promise.reject(new Error('No voice service.'));

export async function startAccounts(
  t: TestContext,
  assistants?: AccountSettings['assistants'],
  speak = silent,
) {
  t.mock.method(globalThis, 'fetch', fakeGoogle);
  const database = new DatabaseSync(':memory:');
  const secret = randomBytes(32).toString('hex');
  const settings = { database, baseURL: origin, secret, google: googleClient, assistants };
  const auth = await createAccounts(settings);
  const log: Parameters<AssistantLog>[0][] = [];
  const tools = assistantHandler(auth, assistantResource(origin), {
    speak,
    log: (entry) => log.push(entry),
  });
  const serve = (request: Request) =>
    assistants && new URL(request.url).pathname === '/mcp' ? tools(request) : auth.handler(request);
  const rows = (table: string) => database.prepare(`select * from "${table}"`).all();
  t.after(() => database.isOpen && database.close());
  const { adapter } = await auth.$context;
  return { adapter, database, rows, log, serve, browser: () => new Browser(serve) };
}

/** Keeps cookies between requests the way one browser profile does. */
export class Browser {
  cookies = new Map<string, string>();
  /** The account this browser believes is signed in. */
  account = '';

  constructor(private readonly handler: (request: Request) => Promise<Response>) {}

  send(method: string, path: string, body?: unknown, from = origin): Promise<Response> {
    const headers = { 'content-type': 'application/json', 'x-clickcue-account': this.account };
    const init = method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) };
    return this.fetch(`/account${path}`, { method, headers, ...init }, from);
  }

  fetch = async (path: Parameters<typeof fetch>[0], init: RequestInit = {}, from = origin) => {
    const headers = new Headers(init.headers);
    headers.set('cookie', [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '));
    headers.set('user-agent', 'private-user-agent');
    headers.set('x-forwarded-for', '203.0.113.7');
    if (init.method !== 'GET') headers.set('origin', from);
    const response = await this.handler(
      new Request(`${origin}${String(path)}`, { ...init, headers }),
    );
    for (const cookie of response.headers.getSetCookie()) {
      const [pair, ...attributes] = cookie.split('; ');
      const split = pair.indexOf('=');
      const name = pair.slice(0, split);
      if (attributes.includes('Max-Age=0')) this.cookies.delete(name);
      else this.cookies.set(name, pair.slice(split + 1));
    }
    return response;
  };

  /** Follows the same redirects as a visitor who picks an account at Google. */
  async signIn(identity: string): Promise<Response> {
    const start = await this.send('POST', '/sign-in/social', {
      provider: 'google',
      callbackURL: '/studio',
    });
    const { url } = (await start.json()) as { url: string };
    const state = new URL(url).searchParams.get('state')!;
    const callback = await this.send('GET', `/callback/google?code=${identity}&state=${state}`);
    this.account = (await this.user())!.id;
    return callback;
  }

  async user() {
    const session = (await (await this.send('GET', '/get-session')).json()) as {
      user: { id: string; email: string };
    } | null;
    return session?.user;
  }

  async email(): Promise<string | undefined> {
    return (await this.user())?.email;
  }

  /** Turns on sync for a small song. */
  async createProject(localId: string): Promise<string> {
    const { id } = (await (await this.send('POST', '/projects', { localId })).json()) as {
      id: string;
    };
    assert.equal((await this.save(id, version())).status, 200);
    return id;
  }

  save(project: string, revision: object): Promise<Response> {
    return this.send('POST', `/projects/${project}/revisions`, revision);
  }

  /** The local ids of the songs this account keeps in the cloud. */
  async projects(): Promise<string[]> {
    const response = await this.send('GET', '/projects');
    return ((await response.json()) as { localId: string }[]).map(({ localId }) => localId);
  }
}

/** A revision as a browser sends it. */
export function version(changes: Record<string, unknown> = {}) {
  const { song } = createDefaultProject();
  return { id: randomUUID(), parent: '', schema: SONG_SCHEMA, song, clips: {}, ...changes };
}

type Project = { head: string; revisions: { id: string; conflict: boolean }[] };

export async function read(browser: Browser, id: string) {
  return (await (await browser.send('GET', `/projects/${id}`)).json()) as Project;
}
export async function answer(request: Promise<Response>) {
  const response = await request;
  const { code, head, missing } = (await response.json()) as Record<string, unknown>;
  return { status: response.status, code, head, missing };
}
export const mp3 = (seed: number) => Buffer.from([0xff, 0xf3, 0x44, seed]).toString('base64');
export const saveClip = async (browser: Browser, id: string, seed: number) =>
  (
    (await (await browser.send('POST', `/projects/${id}/clips`, { base64: mp3(seed) })).json()) as {
      hash: string;
    }
  ).hash;

/** A version whose only cue uses the given recording. */
export function spoken(hash: string, changes: object = {}) {
  const { song } = version();
  const cue = { ...defaultCue(song.sections[0].id), text: 'Reff', audioKey: 'voice' };
  return version({ song: { ...song, cues: [cue] }, clips: { voice: hash }, ...changes });
}
