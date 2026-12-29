import { cimd, type CimdOptions } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { mcp } from '@better-auth/mcp';
import { Injectable } from '@nestjs/common';
import type { BetterAuthPlugin } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { jwt } from 'better-auth/plugins';
import { ACCESS_SECONDS, assistantScopes } from './mcp.model.js';

@Injectable()
export class ClientMetadata {
  // The node transport validates DNS answers and pins the HTTPS connection.
  fetch: CimdOptions['fetchClientMetadataResource'] = fetchClientMetadataResource;
}

const askEveryTime: BetterAuthPlugin = {
  id: 'clickcue-consent',
  hooks: {
    before: [
      {
        matcher: ({ request }) =>
          !!request && new URL(request.url).pathname === '/account/oauth2/authorize',
        handler: createAuthMiddleware((ctx) =>
          Promise.resolve({ context: { query: { ...ctx.query, prompt: 'consent' } } }),
        ),
      },
    ],
  },
};

export function plugins(resource: string, metadata: ClientMetadata) {
  const scopes = assistantScopes();
  return [
    askEveryTime,
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      resource,
      resources: [{ identifier: resource, allowedScopes: scopes }],
      allowPublicClientPrelogin: true,
      loginPage: '/assistant/connect',
      consentPage: '/assistant/connect',
      scopes,
      grantTypes: ['authorization_code'],
      accessTokenExpiresIn: ACCESS_SECONDS,
      clientPrivileges: () => Promise.resolve(false),
    }),
    cimd({
      metadataProfile: 'mcp-2026-07-28',
      originBoundFields: ['redirect_uris', 'post_logout_redirect_uris'],
      fetchClientMetadataResource: metadata.fetch,
    }),
  ];
}
