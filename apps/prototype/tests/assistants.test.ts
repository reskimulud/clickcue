import assert from 'node:assert/strict';
import test from 'node:test';
import { assistantApi } from '../src/assistantApi';
import { clientId, startAssistants, type Assistant } from './assistant';
import { mp3, origin, read, saveClip, spoken, startAccounts, version } from './browser';

const missing = { error: 'SONG_NOT_FOUND' };

/** The next call fails at the door, and asks the musician to choose again. */
async function closed(assistant: Assistant) {
  await assert.rejects(assistant.call('list_songs'));
  assert.equal(assistant.statuses.at(-1), 403);
}

for (const mode of ['auto', 'legacy'] as const)
  test(`an assistant reads the chosen songs and nothing else (${mode})`, async (t) => {
    const { ani, assistant, browser, log } = await startAssistants(t);
    const budi = browser();
    await budi.signIn('budi');
    const [chosen, other, foreign] = [
      await ani.createProject('chosen'),
      await ani.createProject('other'),
      await budi.createProject('foreign'),
    ];
    const app = assistant(undefined, mode);
    const client = await app.connect(ani, { songs: [chosen] });

    const { tools } = await client.listTools();
    assert.deepEqual(
      tools.map(({ name, annotations }) => [name, annotations?.readOnlyHint]),
      [
        ['list_songs', true],
        ['read_song', true],
        ['generate_speech', false],
        ['propose_changes', false],
      ],
    );
    const { songs } = await app.call('list_songs');
    const { head } = await read(ani, chosen);
    assert.deepEqual(songs, [{ id: chosen, title: 'New Song', version: head }]);

    // Songs of this account, of another account and of nobody look the same.
    for (const song of [other, foreign, 'gone']) {
      assert.deepEqual(await app.call('read_song', { song }), missing);
      const draft = { song, version: head, changes: [{ action: 'remove_cue', id: 'x' }] };
      assert.deepEqual(await app.call('propose_changes', draft), missing);
      const lines = [{ text: 'Go', language: 'en-US' }];
      assert.deepEqual(await app.call('generate_speech', { song, lines }), missing);
    }
    assert.deepEqual(Object.keys(log[0]), ['tool', 'result', 'ms']);
    assert.deepEqual(new Set(log.map(({ result }) => result)), new Set(['OK', 'SONG_NOT_FOUND']));
  });

test('two assistants and two accounts keep separate permissions', async (t) => {
  const { ani, assistant, browser } = await startAssistants(t);
  const budi = browser();
  await budi.signIn('budi');
  const [one, two] = [await ani.createProject('one'), await ani.createProject('two')];
  const [first, second] = [assistant(), assistant('other.example.net')];
  await first.connect(ani, { songs: [one] });
  await second.connect(ani, { songs: [two], drafts: false });
  const titles = async (browser = ani) => {
    const rows = await (await browser.send('GET', '/assistants')).json();
    return (rows as { client: string; songs: string[]; drafts: boolean }[]).map((row) => [
      ...[row.client, row.songs.length, row.drafts],
    ]);
  };
  assert.deepEqual(await titles(), [
    [clientId('assistant.example.com'), 1, true],
    [clientId('other.example.net'), 1, false],
  ]);
  assert.deepEqual(await titles(budi), []);
  assert.deepEqual(await first.call('read_song', { song: two }), missing);
  assert.deepEqual(await second.call('read_song', { song: one }), missing);
  assert.equal((await second.propose(two, [{ action: 'remove_cue', id: 'x' }])).error, 'READ_ONLY');

  // Budi cannot give access to Ani's song, or end what Ani allowed.
  const choice = { client: clientId('assistant.example.com'), songs: [one] };
  assert.equal((await budi.send('POST', '/assistants', choice)).status, 404);
  const [row] = (await (await ani.send('GET', '/assistants')).json()) as { id: string }[];
  await budi.send('POST', `/assistants/${row.id}/delete`);
  assert.equal((await first.call('list_songs')).error, undefined);

  // Choosing again replaces the songs, also for the token from before.
  const again = { ...choice, songs: [two] };
  assert.equal((await ani.send('POST', '/assistants', again)).status, 200);
  assert.deepEqual(await first.call('read_song', { song: one }), missing);
  for (const wrong of [{ songs: [] }, { client: 'https://unknown.example/c.json' }, { client: 1 }])
    assert.equal((await ani.send('POST', '/assistants', { ...choice, ...wrong })).status, 422);
});

test('access ends with the next call after each way to end it', async (t) => {
  const { ani, assistant, browser, database, rows } = await startAssistants(t);
  const song = await ani.createProject('song');
  const connect = async (from = ani) => {
    const app = assistant();
    await app.connect(from, { songs: [song] });
    assert.equal((await app.call('list_songs')).error, undefined);
    return app;
  };

  let app = await connect();
  const [row] = rows('assistant');
  await ani.send('POST', `/assistants/${String(row.id)}/delete`);
  await closed(app);

  app = await connect();
  database.exec(`update assistant set expiresAt = '2020-01-01T00:00:00.000Z'`);
  await closed(app);
  assert.deepEqual(await (await ani.send('GET', '/assistants')).json(), []);

  // Signing out on the device that gave access, and from another device.
  const tablet = browser();
  await tablet.signIn('ani');
  app = await connect(tablet);
  await tablet.send('POST', '/sign-out');
  await closed(app);
  const laptop = browser();
  await laptop.signIn('ani');
  app = await connect(laptop);
  assert.equal((await ani.send('POST', '/revoke-other-sessions')).status, 200);
  await closed(app);

  app = await connect();
  await ani.send('POST', `/projects/${song}/delete`);
  assert.deepEqual(await app.call('list_songs'), { songs: [] });
  assert.deepEqual(await app.call('read_song', { song }), missing);

  assert.equal((await ani.send('POST', '/delete-user')).status, 200);
  await closed(app);
  for (const table of ['assistant', 'draft', 'speech', 'oauthConsent', 'project'])
    assert.deepEqual(rows(table), [], table);
});

test('sign-in for assistants shares no identity and lets nobody register an app', async (t) => {
  const { ani, assistant, rows, serve } = await startAssistants(t);
  const song = await ani.createProject('song');
  const app = assistant();
  await app.connect(ani, { songs: [song] });
  const { access_token: token, refresh_token: refresh, id_token: identity } = app.issued!;
  assert.deepEqual([refresh, identity], [undefined, undefined]);
  const claims = Buffer.from(token.split('.')[1], 'base64url').toString();
  assert.ok(!claims.includes('ani@example.test'));

  const redirect = { redirect_uris: ['https://evil.example.com/callback'] };
  for (const path of ['/oauth2/create-client', '/oauth2/register'])
    assert.ok((await ani.send('POST', path, redirect)).status >= 400, path);
  assert.equal(rows('oauthClient').length, 1);
  // The token of an assistant is no session, and a session is no such token.
  const headers = { authorization: `Bearer ${token}`, 'x-clickcue-account': ani.account };
  const songs = await serve(new Request(`${origin}/account/projects`, { headers }));
  assert.equal(songs.status, 401);
  assert.equal((await ani.fetch('/mcp', { method: 'POST' })).status, 401);
  assert.notEqual((await ani.send('GET', '/token')).status, 200);

  // A request that was altered or is too old says so instead of "try again".
  const api = assistantApi(ani.account, ani.fetch);
  await assert.rejects(api.answer('client_id=x&sig=y', 'songs:read'), { reason: 'rejected' });

  // Connecting again asks again, even though the first answer is stored.
  const query = await app.ask(ani);
  const denied = await ani.send('POST', '/oauth2/consent', { accept: false, oauth_query: query });
  const { url } = (await denied.json()) as { url: string };
  assert.equal(new URL(url).searchParams.get('error'), 'access_denied');
});

test('an allowed minute of calls does not grow with more calls', async (t) => {
  const { ani, assistant, database } = await startAssistants(t);
  const app = assistant();
  await app.connect(ani, { songs: [await ani.createProject('song')] });
  database.exec('update assistant set calls = 59');
  assert.equal((await app.call('list_songs')).error, undefined);
  await assert.rejects(app.call('list_songs'));
  assert.equal(app.statuses.at(-1), 429);
  database.exec(`update assistant set countedFrom = '2020-01-01T00:00:00.000Z'`);
  assert.equal((await app.call('list_songs')).error, undefined);
});

test('nothing private reaches the assistant, the log or the console', async (t) => {
  const printed: unknown[] = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const)
    t.mock.method(console, level, (...items: unknown[]) => printed.push(items));
  const { ani, assistant, database, log } = await startAssistants(t);
  const song = await ani.createProject('song');
  const { head } = await read(ani, song);
  const saved = spoken(await saveClip(ani, song, 1), { parent: head });
  const references = [
    { name: 'Private demo.wav', size: 9, sha256: 'a'.repeat(64), gain: 1, offset: 2 },
  ];
  const content = { ...saved, song: { ...saved.song, title: 'Secret title', references } };
  assert.equal((await ani.save(song, content)).status, 200);

  const app = assistant();
  await app.connect(ani, { songs: [song] });
  const seen = JSON.stringify(await app.call('read_song', { song }));
  assert.ok(seen.includes('Secret title') && seen.includes('Reff'));
  for (const secret of ['Private demo', 'aaaa', mp3(1), 'voice', 'ani@example.test', 'gain'])
    assert.ok(!seen.includes(secret), secret);

  await app.propose(song, [{ action: 'remove_section', id: 'Secret id' }]);
  database.exec('drop table revision');
  assert.deepEqual(await app.call('read_song', { song }), { error: 'UNAVAILABLE' });
  assert.deepEqual(
    log.map(({ tool, result }) => [tool, result]),
    [
      ['read_song', 'OK'],
      ['read_song', 'OK'],
      ['propose_changes', 'INVALID_DRAFT'],
      ['read_song', 'UNAVAILABLE'],
    ],
  );
  const written = JSON.stringify([printed, log]);
  for (const secret of ['Secret', 'Reff', song, app.issued!.access_token, 'ani@'])
    assert.ok(!written.includes(secret), secret);
});

test('without the setting there is no trace of the integration', async (t) => {
  const { browser, rows, serve } = await startAccounts(t);
  const ani = browser();
  await ani.signIn('ani');
  const song = await ani.createProject('song');
  const { head } = await read(ani, song);
  assert.equal((await ani.save(song, version({ parent: head }))).status, 200);
  const paths = [
    '/mcp',
    '/.well-known/oauth-protected-resource/mcp',
    '/.well-known/oauth-authorization-server/account',
    ...['/jwks', '/oauth2/authorize', '/assistants'].map((path) => `/account${path}`),
    ...['drafts', 'speech'].map((path) => `/account/projects/${song}/${path}`),
  ];
  for (const path of paths) {
    const headers = { cookie: [...ani.cookies].map((pair) => pair.join('=')).join('; ') };
    assert.equal((await serve(new Request(origin + path, { headers }))).status, 404, path);
  }
  const tables = rows('sqlite_master').map(({ name }) => String(name));
  assert.ok(!tables.some((name) => /assistant|draft|speech|oauth|jwks/i.test(name)));
});
