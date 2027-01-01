import { requireMcpAuth } from '@better-auth/mcp';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { createInsufficientScopeError } from 'better-auth/oauth2';
import { AccountDatabase } from '../accounts/account-database.js';
import { AccountService } from '../accounts/account.service.js';
import { googleAuth, type GoogleAuth } from '../accounts/google.js';
import { assistantReturn } from '../contracts/assistant-redirect.js';
import { ConnectionService } from './connection.service.js';
import { DraftService } from './draft.service.js';
import { SpeechService } from './speech.service.js';
import { createTools } from './tools.js';
import { consent, requestedClient, requireRedirect } from './mcp.dto.js';
import { assistantScopes, assistantPermissions, READ_SCOPE } from './mcp.model.js';
import { ClientMetadata, plugins } from './provider.js';

@Injectable()
export class McpService {
  private provider?: GoogleAuth;

  constructor(
    @Inject(AccountService) private readonly accounts: AccountService,
    @Inject(AccountDatabase) private readonly store: AccountDatabase,
    @Inject(ClientMetadata) private readonly metadata: ClientMetadata,
    @Inject(DraftService) private readonly drafts: DraftService,
    @Inject(SpeechService) private readonly speech: SpeechService,
    @Inject(ConnectionService) private readonly connections: ConnectionService,
  ) {}

  // Use the same cookies and database without installing OAuth endpoints on Google sign-in.
  private get auth() {
    const origin = this.accounts.origin;
    return (this.provider ??= googleAuth(
      origin,
      this.store.required,
      plugins(origin + '/mcp', this.metadata),
    ));
  }

  async oauth(request: Request) {
    const url = new URL(request.url);
    const authorize = url.pathname === '/account/oauth2/authorize';
    if (authorize) requireRedirect(url.searchParams);
    const response = await this.auth.handler(request);
    const location = response.headers.get('location');
    if (location) {
      const target = new URL(location, this.accounts.origin);
      if (
        !authorize ||
        target.origin !== this.accounts.origin ||
        target.pathname !== '/assistant/connect'
      )
        throw new BadRequestException();
    }
    return response;
  }

  // Better Auth checks the signature, expiry and client binding before we show a name.
  private async verify(input: unknown) {
    const { oauth_query, client_id, drafts } = requestedClient(input);
    const result = await this.auth.handler(
      new Request(this.accounts.origin + '/account/oauth2/public-client-prelogin', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: this.accounts.origin },
        body: JSON.stringify({ oauth_query, client_id }),
      }),
    );
    if (!result.ok) throw new BadRequestException({ code: 'INVALID_ASSISTANT' });
    const info = (await result.json()) as { client_id?: unknown; client_name?: unknown };
    if (info.client_id !== client_id) throw new BadRequestException();
    const name = typeof info.client_name === 'string' ? info.client_name : '';
    const app = { client: client_id, name, ...assistantPermissions(drafts, true) };
    return { app, query: new URLSearchParams(oauth_query).toString() };
  }

  async describe(input: unknown) {
    return (await this.verify(input)).app;
  }

  async signIn(cookie: string, input: unknown) {
    const { query } = await this.verify(input);
    return this.accounts.signIn(cookie, {
      provider: 'google',
      callbackURL: `/assistant/connect?${query}`,
    });
  }

  async answer(cookie: string, input: unknown) {
    const { body, callback } = consent(input);
    const result = await this.auth.handler(
      new Request(this.accounts.origin + '/account/oauth2/consent', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: this.accounts.origin, cookie },
        body: JSON.stringify(body),
      }),
    );
    if (!result.ok) throw new BadRequestException({ code: 'INVALID_CONSENT' });
    const { url } = (await result.json()) as { url?: unknown };
    if (typeof url !== 'string' || !assistantReturn(callback, url)) throw new BadRequestException();
    return { url };
  }

  handle(request: Request) {
    return requireMcpAuth(
      this.auth,
      async (req, { sub, azp, scope }) => {
        if (typeof sub !== 'string' || typeof azp !== 'string' || typeof scope !== 'string')
          throw createInsufficientScopeError([READ_SCOPE]);
        const access = await this.connections.admit(sub, azp, scope);
        if (!access) throw createInsufficientScopeError([READ_SCOPE]);
        if (access === 'busy')
          return Response.json(
            { jsonrpc: '2.0', error: { code: -32000, message: 'Too many requests' }, id: null },
            { status: 429, headers: { 'retry-after': '60' } },
          );
        // Stateless transport. No persistent server-to-client event stream.
        if (req.method === 'GET')
          return new Response(null, { status: 405, headers: { Allow: 'POST' } });
        const handler = createMcpHandler(() => createTools(this.drafts, access, this.speech), {
          maxRequestBodySize: 256 * 1024,
          onerror: () => {
            /* Never log request data. */
          },
        });
        return handler.fetch(req);
      },
      {
        resource: this.accounts.origin + '/mcp',
        requiredScopes: [READ_SCOPE],
        challengeScopes: assistantScopes(),
      },
    )(request);
  }
}
