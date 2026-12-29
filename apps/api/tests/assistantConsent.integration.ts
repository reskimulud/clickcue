import assert from 'node:assert/strict';
import test from 'node:test';
import { setup } from './mcp-fixture.js';

test('the connect page verifies the signed client before sign-in and offers only enabled permissions', async (t) => {
  const { b, assistant } = await setup(t);
  const bot = assistant();
  const oauth_query = await bot.ask(b);
  const describe = (query: string) => b.send('/assistants/request', { oauth_query: query });
  const result = await describe(oauth_query);
  assert.equal(result.statusCode, 200, result.body);
  assert.equal(result.json().client, bot.clientMetadataUrl);
  assert.ok(result.json().name);
  assert.equal(result.json().drafts, true);
  assert.equal(result.json().speech, false);
  assert.ok((await describe(oauth_query + '&extra=1')).statusCode >= 400);
  process.env.MCP_SPEECH_ENABLED = 'true';
  assert.equal((await describe(oauth_query)).json().speech, true);
  process.env.MCP_DRAFTS_ENABLED = 'false';
  const disabled = (await describe(oauth_query)).json();
  assert.equal(disabled.drafts, false);
  assert.equal(disabled.speech, false);
});

test('Google returns only to a verified request, then a fresh song choice is required', async (t) => {
  const { a, assistant, id } = await setup(t);
  const bot = assistant();
  const email = (await a.send('/get-session')).json().user.email;
  await a.send('/sign-out', {});
  const oauth_query = await bot.ask(a);
  assert.ok(
    (await a.send('/assistants/sign-in', { oauth_query: oauth_query + '&extra=1' })).statusCode >=
      400,
  );
  await a.login(email.split('@')[0], oauth_query);
  assert.deepEqual((await a.send('/assistants')).json(), []);
  const result = await a.send('/oauth2/consent', {
    oauth_query,
    accept: true,
    scope: 'songs:read',
  });
  assert.equal(result.statusCode, 200);
  assert.equal(
    (await a.send('/assistants', { client: bot.clientMetadataUrl, songs: [id] })).statusCode,
    200,
  );
  await bot.finish(result.json().url);
  await bot.listTools();
});

test('read-only discovery and consent still work with both optional permissions off', async (t) => {
  const { a, assistant, id } = await setup(t);
  delete process.env.MCP_DRAFTS_ENABLED;
  const bot = assistant();
  const oauth_query = await bot.ask(a);
  const info = await a.send('/assistants/request', { oauth_query });
  assert.equal(info.statusCode, 200);
  assert.equal(info.json().drafts, false);
  assert.equal(info.json().speech, false);
  await bot.connect(a, [id]);
  await bot.listTools();
});
