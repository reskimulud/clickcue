import { requireMcpAuth } from '@better-auth/mcp';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { createInsufficientScopeError } from 'better-auth/oauth2';
import { AccountDatabase } from '../accounts/account-database.js';
import { AccountService } from '../accounts/account.service.js';
import { googleAuth, type GoogleAuth } from '../accounts/google.js';
import { ConnectionService } from './connection.service.js';
import { consent, returnOrigin } from './mcp.dto.js';
import { DRAFT_SCOPE, READ_SCOPE } from './mcp.model.js';
import { ClientMetadata, plugins } from './provider.js';

@Injectable()
export class McpService {
  private provider?: GoogleAuth;

  constructor(
    @Inject(AccountService) private readonly accounts: AccountService,
    @Inject(AccountDatabase) private readonly store: AccountDatabase,
    @Inject(ClientMetadata) private readonly metadata: ClientMetadata,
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
    if (authorize) returnOrigin(url.searchParams);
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

  async answer(cookie: string, input: unknown) {
    const { body, origin } = consent(input);
    const result = await this.auth.handler(
      new Request(this.accounts.origin + '/account/oauth2/consent', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: this.accounts.origin, cookie },
        body: JSON.stringify(body),
      }),
    );
    if (!result.ok) throw new BadRequestException({ code: 'INVALID_CONSENT' });
    const { url } = (await result.json()) as { url?: unknown };
    if (typeof url !== 'string' || URL.parse(url)?.origin !== origin)
      throw new BadRequestException();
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
        // Song tools are registered separately from connection management.
        const handler = createMcpHandler(
          () =>
            new McpServer({ name: 'clickcue', version: '0.1.0' }, { capabilities: { tools: {} } }),
          {
            maxRequestBodySize: 256 * 1024,
            onerror: () => {
              /* Never log request data. */
            },
          },
        );
        return handler.fetch(req);
      },
      {
        resource: this.accounts.origin + '/mcp',
        requiredScopes: [READ_SCOPE],
        challengeScopes: [READ_SCOPE, DRAFT_SCOPE],
      },
    )(request);
  }
}
