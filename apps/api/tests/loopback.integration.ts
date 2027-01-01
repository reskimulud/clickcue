import assert from 'node:assert/strict';
import test from 'node:test';
import { ClientMetadata } from '../src/mcp/provider.js';
import { Assistant, serve, setup } from './mcp-fixture.js';

const client = 'https://opencode.ai/oauth/opencode/client.json';

class DesktopAssistant extends Assistant {
  override get clientMetadataUrl() {
    return client;
  }
  override get redirectUrl() {
    return 'http://127.0.0.1:49152/callback';
  }
}

test('OpenCode can authorize with an ephemeral loopback port and redeem the code with PKCE', async (t) => {
  const { a, app, peer, id, address } = await setup(t);
  for (const api of [app, peer]) {
    // Model the public CIMD in anomalyco/opencode services/site/src/lib/meta.ts.
    api.get(ClientMetadata).fetch = async () =>
      Response.json({
        client_id: client,
        client_name: 'opencode',
        client_uri: 'https://opencode.ai',
        logo_uri: 'https://opencode.ai/web-app-manifest-512x512.png',
        application_type: 'native',
        redirect_uris: [
          'http://127.0.0.1/callback',
          'http://localhost/callback',
          'http://127.0.0.1/mcp/oauth/callback',
        ],
        token_endpoint_auth_methods_supported: ['none'],
        token_endpoint_auth_method: 'none',
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
      });
  }
  const bot = new DesktopAssistant(serve(peer, address));
  const oauth_query = await bot.ask(a);
  const info = await a.send('/assistants/request', { oauth_query });
  assert.equal(info.statusCode, 200);
  assert.equal(info.json().client, client);
  const altered = new URLSearchParams(oauth_query);
  altered.set('redirect_uri', 'http://127.0.0.1:49153/callback');
  const changed = await a.send('/oauth2/consent', {
    accept: true,
    scope: 'songs:read',
    oauth_query: altered.toString(),
  });
  assert.ok(changed.statusCode >= 400);
  const denied = await a.send('/oauth2/consent', { accept: false, oauth_query });
  assert.equal(denied.statusCode, 200);
  const url = new URL(denied.json().url);
  assert.equal(url.origin + url.pathname, bot.redirectUrl);
  assert.equal(url.searchParams.get('error'), 'access_denied');
  assert.equal(url.searchParams.get('state'), bot.state());
  await bot.connect(a, [id], true);
  assert.ok((await bot.listTools()).tools.some((tool) => tool.name === 'propose_changes'));
  assert.equal(bot.issued?.refresh_token, undefined);
  const request = await bot.start();
  request.searchParams.set('redirect_uri', bot.redirectUrl + '/other');
  const mismatch = await a.send('/oauth2/authorize' + request.search);
  assert.ok(mismatch.statusCode >= 400);
  assert.equal(mismatch.headers.location, undefined);
});
