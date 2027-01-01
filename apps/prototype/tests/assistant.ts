import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import {
  Client,
  StreamableHTTPClientTransport,
  type OAuthClientInformationMixed,
  type OAuthClientProvider,
  type OAuthDiscoveryState,
  type OAuthTokens,
} from '@modelcontextprotocol/client';
import type { Speak } from '../src/speech';
import { origin as testOrigin, startAccounts, type Browser } from './browser';

type Serve = (request: Request) => Promise<Response>;
export type Choice = { songs: string[]; drafts?: boolean; speech?: boolean };
type Result = { error?: string; [field: string]: unknown };

export const clientId = (host: string) => `https://${host}/client.json`;

/** Every assistant describes itself at its own address. Nothing leaves the test. */
export const fetchClientMetadataResource = (resource: string | URL | Request) => {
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

/** One silent frame of 24 ms, as Google's voices send them. */
const FRAME = Buffer.concat([Buffer.from([0xff, 0xf3, 0x44, 0xc4]), Buffer.alloc(92)]);
/** Speech of 0.12 seconds for each character. */
export const speech = (text: string) =>
  Buffer.concat(Array<Buffer>(text.length * 5).fill(FRAME)).toString('base64');
/** Stands in for the paid voice service. */
export const fakeSpeak: Speak = ({ text }) =>
  Promise.resolve({ mimeType: 'audio/mpeg', base64: speech(text) });

/** An assistant app that uses the official client from sign-in to tool call. */
export class Assistant implements OAuthClientProvider {
  issued?: OAuthTokens;
  asked?: URL;
  statuses: number[] = [];
  private client?: Client;
  private pending?: StreamableHTTPClientTransport;
  private information?: OAuthClientInformationMixed;
  private verifier = '';
  private discovered?: OAuthDiscoveryState;

  constructor(
    private readonly serve: Serve,
    private readonly host = 'assistant.example.com',
    private readonly mode: 'auto' | 'legacy' = 'auto',
    private readonly origin = testOrigin,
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
    return new StreamableHTTPClientTransport(new URL(`${this.origin}/mcp`), {
      authProvider: this,
      fetch: async (url, init) => {
        const response = await this.serve(new Request(url, init));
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

  /** Asks for access and returns the signed query that ClickCue's own page gets. */
  async ask(browser: Browser) {
    const { pathname, search } = await this.start();
    const response = await browser.fetch(pathname + search);
    const page = new URL(response.headers.get('location')!, this.origin);
    assert.equal(page.pathname, '/assistant/connect');
    return page.search.slice(1);
  }

  /** Follows the steps of the consent page for a musician who allows access. */
  async connect(browser: Browser, { songs, drafts = true, speech: speaks = true }: Choice) {
    const query = await this.ask(browser);
    const scope = drafts ? 'songs:read drafts:write' : 'songs:read';
    const consent = await browser.send('POST', '/oauth2/consent', {
      ...{ accept: true, scope, oauth_query: query },
    });
    assert.equal(consent.status, 200);
    const choice = { client: this.clientMetadataUrl, songs, drafts, speech: speaks };
    const chosen = await browser.send('POST', '/assistants', choice);
    assert.equal(chosen.status, 200);
    const { url } = (await consent.json()) as { url: string };
    return this.finish(url);
  }

  async call(name: string, input: object = {}): Promise<Result> {
    const result = await this.client!.callTool({ name, arguments: { ...input } });
    const [content] = result.content;
    assert.equal(content.type, 'text');
    const text = 'text' in content ? String(content.text) : '';
    if (!text.startsWith('{')) return { error: 'REFUSED', text };
    const data = JSON.parse(text) as Result;
    assert.equal(result.isError === true, data.error !== undefined);
    return data;
  }

  /** Reads a song and proposes changes for the version it got. */
  async propose(song: string, changes: object[]) {
    const { version } = await this.call('read_song', { song });
    return this.call('propose_changes', { song, version, changes });
  }
}

/** An account service with the integration on, and one signed-in musician. */
export async function startAssistants(t: TestContext, speak = fakeSpeak) {
  const service = await startAccounts(t, { fetchClientMetadataResource }, speak);
  const ani = service.browser();
  await ani.signIn('ani');
  return {
    ...service,
    ani,
    assistant: (...args: [host?: string, mode?: 'auto' | 'legacy']) =>
      new Assistant(service.serve, ...args),
  };
}
