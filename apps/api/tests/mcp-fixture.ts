import assert from 'node:assert/strict';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  Client,
  StreamableHTTPClientTransport,
  type OAuthClientInformationMixed,
  type OAuthClientProvider,
  type OAuthDiscoveryState,
  type OAuthTokens,
} from '@modelcontextprotocol/client';
import { randomUUID } from 'node:crypto';
import type { TestContext } from 'node:test';
import { ClientMetadata } from '../src/mcp/provider.js';
import { attempt } from './song-fixture.js';
import { origin, setupProject, type Browser } from './account-fixture.js';

export const serve =
  (app: NestFastifyApplication, remoteAddress: string) => async (request: Request) => {
    const url = new URL(request.url);
    assert.equal(url.origin, origin);
    const res = await app.inject({
      url: url.pathname + url.search,
      method: request.method as 'GET' | 'POST',
      headers: Object.fromEntries(request.headers),
      payload: request.body ? await request.text() : undefined,
      remoteAddress,
    });
    const headers = new Headers();
    for (const [key, value] of Object.entries(res.headers))
      if (value !== undefined) headers.set(key, String(value));
    return new Response([204, 304].includes(res.statusCode) ? null : res.body, {
      status: res.statusCode,
      headers,
    });
  };
type Serve = ReturnType<typeof serve>;
const clientId = (host: string) => `https://${host}/client.json`;

/** Every assistant describes itself at its own address. Nothing leaves the test. */
const fetchClientMetadataResource = (resource: string | URL | Request) => {
  const url = resource instanceof Request ? resource.url : String(resource);
  const { hostname, pathname } = new URL(url);
  assert.equal(pathname, '/client.json');
  return Promise.resolve(
    Response.json({
      client_id: url,
      client_name: `Assistant at ${hostname}`,
      redirect_uris: [`https://${hostname}/callback`],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code'],
      response_types: ['code'],
    }),
  );
};

/** An assistant app that uses the official client from sign-in to tool call. */
export class Assistant implements OAuthClientProvider {
  issued?: OAuthTokens;
  asked?: URL;
  statuses: number[] = [];
  versions = new Set<string>();
  private client?: Client;
  private pending?: StreamableHTTPClientTransport;
  private information?: OAuthClientInformationMixed;
  private verifier = '';
  private discovered?: OAuthDiscoveryState;

  constructor(
    private readonly serve: Serve,
    private readonly host = 'assistant.example.com',
    private readonly mode: 'auto' | 'legacy' = 'auto',
  ) {}

  get clientMetadataUrl() {
    return clientId(this.host);
  }
  get redirectUrl() {
    return `https://${this.host}/callback`;
  }
  get clientMetadata() {
    return { client_name: 'Unused', redirect_uris: [this.redirectUrl] };
  }
  state = () => 'state';
  clientInformation = () => this.information;
  saveClientInformation = (information: OAuthClientInformationMixed) => {
    this.information = information;
  };
  tokens = () => this.issued;
  saveTokens = (tokens: OAuthTokens) => {
    this.issued = tokens;
  };
  redirectToAuthorization = (url: URL) => {
    this.asked = url;
  };
  saveCodeVerifier = (verifier: string) => {
    this.verifier = verifier;
  };
  codeVerifier = () => this.verifier;
  saveDiscoveryState = (state: OAuthDiscoveryState) => {
    this.discovered = state;
  };
  discoveryState = () => this.discovered;

  private transport() {
    return new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), {
      authProvider: this,
      fetch: async (url, init) => {
        const request = new Request(url, init);
        const version = request.headers.get('mcp-protocol-version');
        if (version) this.versions.add(version);
        const response = await this.serve(request);
        if (new URL(url).pathname === '/mcp') this.statuses.push(response.status);
        return response;
      },
    });
  }

  async open() {
    this.client = new Client(
      { name: 'test', version: '1' },
      { versionNegotiation: { mode: this.mode } },
    );
    await this.client.connect(this.transport());
    return this.client;
  }

  /** Tries to connect, and returns the address where the musician can allow it. */
  async start(): Promise<URL> {
    this.asked = undefined;
    this.issued = undefined;
    this.pending = this.transport();
    const client = new Client({ name: 'test', version: '1' });
    await assert.rejects(client.connect(this.pending));
    assert.ok(this.asked);
    return this.asked;
  }

  /** Continues with the address that the musician's browser came back with. */
  async finish(address: string) {
    await this.pending!.finishAuth(new URL(address).searchParams);
    return this.open();
  }

  async ask(browser: Browser) {
    const { pathname, search } = await this.start();
    assert.equal(pathname, '/account/oauth2/authorize');
    const response = await browser.send('/oauth2/authorize' + search);
    assert.equal(response.statusCode, 302);
    const page = new URL(String(response.headers.location), origin);
    assert.equal(page.origin, origin);
    assert.equal(page.pathname, '/assistant/connect');
    return page.search.slice(1);
  }

  async connect(browser: Browser, songs: string[], drafts = false, speech = false) {
    const oauth_query = await this.ask(browser);
    const scope = drafts ? 'songs:read drafts:write' : 'songs:read';
    const consent = await browser.send('/oauth2/consent', { accept: true, scope, oauth_query });
    assert.equal(consent.statusCode, 200);
    const chosen = await browser.send('/assistants', {
      client: this.clientMetadataUrl,
      songs,
      drafts,
      speech,
    });
    assert.equal(chosen.statusCode, 200);
    return this.finish(consent.json().url);
  }

  async call(name: string, args: Record<string, unknown> = {}) {
    const result = await this.client!.callTool({ name, arguments: args });
    const first = result.content[0];
    assert.equal(first.type, 'text');
    if (!first.text.startsWith('{')) {
      assert.equal(result.isError, true);
      return { error: 'REFUSED' } as Record<string, unknown>;
    }
    const data = JSON.parse(first.text) as Record<string, unknown>;
    assert.equal(result.isError === true, data.error !== undefined);
    return data;
  }

  async listTools() {
    return this.client!.listTools();
  }
}

export async function setup(t: TestContext, voice = false) {
  // Both API replicas must decrypt the same signing key across runs.
  const address = '2001:db8::' + randomUUID().slice(0, 4) + ':' + randomUUID().slice(0, 4);
  const ctx = await setupProject(t, {
    secret: 'disposable-fixture-only-signing-key-74',
    address,
    voice,
  });
  process.env.MCP_ENABLED = 'true';
  process.env.MCP_DRAFTS_ENABLED = 'true';
  for (const api of [ctx.app, ctx.peer])
    api.get(ClientMetadata).fetch = fetchClientMetadataResource;
  const save = await ctx.a.send(ctx.path + '/revisions', attempt());
  assert.equal(save.statusCode, 200);
  const assistant = (mode: 'auto' | 'legacy' = 'auto') =>
    new Assistant(serve(ctx.peer, address), randomUUID() + '.example.com', mode);
  return { ...ctx, assistant, address };
}

export async function refused(bot: Assistant) {
  await assert.rejects(bot.listTools());
  assert.equal(bot.statuses.at(-1), 403);
}

export async function negotiate(t: TestContext, mode: 'auto' | 'legacy') {
  const { assistant, a, id, app } = await setup(t);
  const bot = assistant(mode);
  const client = await bot.connect(a, [id], true);
  assert.deepEqual(
    (await client.listTools()).tools.map((tool) => tool.name),
    ['list_songs', 'read_song', 'propose_changes'],
  );
  assert.ok(
    bot.versions.has(mode === 'auto' ? '2026-07-28' : '2025-11-25'),
    JSON.stringify([...bot.versions]),
  );
  const { refresh_token, id_token, expires_in } = bot.issued!;
  assert.deepEqual([refresh_token, id_token, expires_in], [undefined, undefined, 28800]);
  return { app, a, bot, id };
}
