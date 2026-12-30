import assert from 'node:assert/strict';
import test from 'node:test';
import { setup } from './mcp-fixture.js';
import { attempt, mp3 } from './song-fixture.js';

test('rollback isolates each capability and leaves local voice and maintenance available', async (t) => {
  const { a, id, path, peer, db, assistant, cleanup } = await setup(t, true);
  process.env.SHARING_ENABLED = 'true';
  process.env.MCP_SPEECH_ENABLED = 'true';
  const bot = assistant();
  await bot.connect(a, [id], true, true);
  const tools = async () => (await bot.listTools()).tools.map((tool) => tool.name);
  assert.ok((await tools()).includes('generate_speech'));
  const { head } = await db.project.findUniqueOrThrow({ where: { id } });
  const links = path + '/shares';
  const created = await a.send(links, { revision: head });
  assert.equal(created.statusCode, 200);
  const read = () =>
    peer.inject({ url: '/account/shared', headers: { 'x-clickcue-share': created.json().code } });
  process.env.MCP_SPEECH_ENABLED = 'false';
  assert.deepEqual(await tools(), ['list_songs', 'read_song', 'propose_changes']);
  process.env.MCP_DRAFTS_ENABLED = 'false';
  assert.deepEqual(await tools(), ['list_songs', 'read_song']);
  process.env.MCP_ENABLED = 'false';
  await assert.rejects(bot.listTools());
  assert.equal(bot.statuses.at(-1), 404);
  assert.equal((await read()).statusCode, 200);
  process.env.SHARING_ENABLED = 'false';
  assert.equal((await read()).statusCode, 404);
  assert.equal((await a.send(links)).statusCode, 404);
  assert.equal((await a.send(path)).statusCode, 200);
  process.env.SYNC_ENABLED = 'false';
  assert.equal((await a.send(path + '/revisions', attempt(head))).statusCode, 404);
  assert.equal((await a.send('/get-session')).json().user.id, a.account);
  const origin = process.env.ACCOUNT_ORIGIN;
  delete process.env.ACCOUNT_ORIGIN;
  assert.equal((await a.send('/get-session')).statusCode, 404);
  const voice = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ audioContent: mp3() }),
  );
  assert.equal(
    (await peer.inject({ method: 'POST', url: '/tts', payload: { text: 'Local' } })).statusCode,
    200,
  );
  assert.equal(voice.mock.callCount(), 1);
  await db.share.update({ where: { id: created.json().id }, data: { expiresAt: new Date(0) } });
  await cleanup();
  await cleanup();
  process.env.ACCOUNT_ORIGIN = origin;
  process.env.SYNC_ENABLED = 'true';
  process.env.SHARING_ENABLED = 'true';
  assert.equal((await read()).statusCode, 404);
  assert.equal((await a.send(path)).json().head, head);
  assert.equal(await db.revision.count({ where: { projectId: id } }), 1);
});

test('fresh account deletion removes synced audio, snapshot, assistant grants and all draft state', async (t) => {
  const { a, b, id, path, peer, db, assistant, other, cleanup } = await setup(t, true);
  await b.login(other);
  process.env.SHARING_ENABLED = 'true';
  process.env.MCP_SPEECH_ENABLED = 'true';
  const bot = assistant();
  await bot.connect(a, [id], true, true);
  const { head } = await db.project.findUniqueOrThrow({ where: { id } });
  const { hash } = (await a.send(path + '/clips', { base64: mp3() })).json();
  const next = attempt(head, { voice: hash });
  assert.equal((await a.send(path + '/revisions', next)).statusCode, 200);
  const version = next.id;
  const link = await a.send(path + '/shares', { revision: version });
  assert.equal(link.statusCode, 200);
  const propose = (bpm: number) =>
    bot.call('propose_changes', {
      song: id,
      version,
      changes: [{ action: 'update_section', id: 'verse', bpm }],
    });
  const first = await propose(90);
  assert.equal(first.status, 'waiting');
  assert.equal((await a.send(path + '/drafts/' + first.draft + '/answer', {})).statusCode, 200);
  assert.equal((await propose(100)).status, 'waiting');
  t.mock.method(globalThis, 'fetch', async () => Response.json({ audioContent: mp3() }));
  const speech = await bot.call('generate_speech', {
    song: id,
    lines: [{ text: 'Ready', language: 'en-US' }],
  });
  assert.equal(speech.charactersLeft, 4995);
  const owner = { where: { userId: a.account } };
  const project = { where: { projectId: id } };
  const counts = () =>
    Promise.all([
      db.user.count({ where: { id: a.account } }),
      db.account.count(owner),
      db.session.count(owner),
      db.assistant.count(owner),
      db.project.count(owner),
      db.assistantSong.count(project),
      db.revision.count(project),
      db.clip.count(project),
      db.share.count(project),
      db.assistantDraft.count(project),
      db.draftAnswer.count(project),
      db.draftSpeech.count(project),
      db.oauthConsent.count(owner),
    ]);
  const live = await counts();
  assert.ok(
    live.every((n) => n > 0),
    JSON.stringify(live),
  );
  assert.equal((await a.send('/delete-user', {})).statusCode, 200);
  assert.deepEqual(
    await counts(),
    live.map(() => 0),
  );
  assert.equal((await a.send('/get-session')).json(), null);
  assert.equal(
    (
      await peer.inject({
        url: '/account/shared',
        headers: { 'x-clickcue-share': link.json().code },
      })
    ).statusCode,
    404,
  );
  await assert.rejects(bot.listTools());
  await cleanup();
  await cleanup();
  assert.equal((await b.send('/get-session')).json().user.id, b.account);
});
