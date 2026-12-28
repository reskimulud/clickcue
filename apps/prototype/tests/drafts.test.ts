import assert from 'node:assert/strict';
import test from 'node:test';
import type { Change } from '../src/draftSchema';
import { startAssistants } from './assistant';
import { read, version } from './browser';

type Draft = { id: string; version: string; name: string; client: string; changes: Change[] };

/** One connected assistant and one song, whose section id is known. */
async function start(t: Parameters<typeof startAssistants>[0]) {
  const service = await startAssistants(t);
  const { ani, assistant } = service;
  const song = await ani.createProject('song');
  const app = assistant();
  await app.connect(ani, { songs: [song] });
  const { sections } = await app.call('read_song', { song });
  const section = (sections as { id: string }[])[0].id;
  const tempo = (bpm: number) => ({ action: 'update_section', id: section, bpm }) as const;
  const drafts = async (browser = ani) =>
    (await (await browser.send('GET', `/projects/${song}/drafts`)).json()) as Draft[];
  const answer = (id: string, browser = ani) =>
    browser.send('POST', `/projects/${song}/drafts/${id}/answer`);
  return { ...service, app, song, section, tempo, drafts, answer };
}

test('a proposal waits for the musician and leaves the song alone', async (t) => {
  const { ani, app, song, tempo, drafts, rows } = await start(t);
  const before = [rows('project'), rows('revision'), rows('clip')];
  const { draft, status } = await app.propose(song, [tempo(99)]);
  assert.equal(status, 'waiting');
  assert.deepEqual([rows('project'), rows('revision'), rows('clip')], before);
  const [waiting] = await drafts();
  const { head } = await read(ani, song);
  assert.deepEqual(
    [waiting.id, waiting.version, waiting.name, waiting.changes],
    [draft, head, 'Assistant at assistant.example.com', [tempo(99)]],
  );
});

test('a repeated proposal stays one draft, also after the answer', async (t) => {
  const { app, song, tempo, drafts, answer, rows } = await start(t);
  const [first, second] = await Promise.all([
    app.propose(song, [tempo(99)]),
    app.propose(song, [tempo(99)]),
  ]);
  assert.deepEqual(first, second);
  assert.equal((await drafts()).length, 1);

  assert.equal((await answer(String(first.draft))).status, 200);
  assert.deepEqual(await drafts(), []);
  assert.deepEqual(
    rows('draft').map(({ changes }) => changes),
    [''],
  );
  assert.deepEqual(await app.propose(song, [tempo(99)]), {
    draft: first.draft,
    status: 'answered',
  });
  assert.deepEqual(await drafts(), []);
});

test('repeating an answered draft leaves a newer one alone', async (t) => {
  const { ani, app, song, tempo, drafts, answer } = await start(t);
  const waiting = async () => (await drafts()).map(({ id }) => id);
  const [first, second] = [tempo(91), tempo(92)];
  const rejected = await app.propose(song, [first]);
  // Two tabs can answer at once.
  const answers = await Promise.all([1, 2].map(() => answer(String(rejected.draft))));
  assert.deepEqual(
    answers.map(({ status }) => status),
    [200, 200],
  );
  const newer = await app.propose(song, [second]);
  assert.deepEqual(await app.propose(song, [first]), {
    draft: rejected.draft,
    status: 'answered',
  });
  assert.deepEqual(await waiting(), [newer.draft]);

  // Every answer counts, not only the last one, also after the song moved on.
  await answer(String(newer.draft));
  const { head } = await read(ani, song);
  assert.equal((await ani.save(song, version({ parent: head }))).status, 200);
  const { sections } = await app.call('read_song', { song });
  const { id } = (sections as { id: string }[])[0];
  const last = await app.propose(song, [{ ...tempo(93), id }]);
  assert.equal(last.status, 'waiting');
  for (const [changes, { draft }] of [
    [first, rejected],
    [second, newer],
  ] as const)
    assert.deepEqual(
      await app.call('propose_changes', { song, version: head, changes: [changes] }),
      { draft, status: 'answered' },
    );
  assert.deepEqual(await waiting(), [last.draft]);
});

test('malformed and late proposals leave nothing behind', async (t) => {
  const { ani, app, song, section, tempo, rows } = await start(t);
  const { head } = await read(ani, song);
  const errors = async (changes: unknown, from = head) =>
    (await app.call('propose_changes', { song, version: from, changes })).error;
  const wrong = [
    [],
    [tempo(900)],
    [{ ...tempo(99), references: [] }],
    [{ action: 'apply_draft' }],
    'remove everything',
    Array(201).fill(tempo(99)),
  ];
  for (const changes of wrong) assert.equal(await errors(changes), 'REFUSED');
  assert.equal(
    await errors([tempo(99), { action: 'remove_section', id: section }]),
    'INVALID_DRAFT',
  );
  assert.equal(await errors([tempo(120)]), 'INVALID_DRAFT');
  assert.equal(await errors([tempo(99)], 'old'), 'SONG_CHANGED');
  const large = [{ ...tempo(99), name: 'x'.repeat(300_000) }];
  await assert.rejects(errors(large));
  assert.equal(app.statuses.at(-1), 413);

  assert.equal((await ani.save(song, version({ parent: head }))).status, 200);
  assert.equal(await errors([tempo(99)]), 'SONG_CHANGED');
  assert.deepEqual(rows('draft'), []);
});

test('an assistant replaces its own waiting draft and can read it again', async (t) => {
  const { ani, app, assistant, song, tempo, drafts, answer, rows } = await start(t);
  const waiting = async () => (await app.call('read_song', { song })).draft;
  assert.equal(await waiting(), undefined);
  const first = await app.propose(song, [tempo(91)]);
  const second = await app.propose(song, [tempo(92)]);
  assert.notEqual(first.draft, second.draft);
  const { head } = await read(ani, song);
  assert.deepEqual(await waiting(), { version: head, changes: [tempo(92)] });
  assert.deepEqual(
    (await drafts()).map(({ id }) => id),
    [second.draft],
  );

  // Another assistant has its own draft, and cannot see or replace this one.
  const other = assistant('other.example.net');
  await other.connect(ani, { songs: [song] });
  assert.equal((await other.call('read_song', { song })).draft, undefined);
  await other.propose(song, [tempo(93)]);
  assert.equal((await drafts()).length, 2);

  // Different drafts at the same moment leave one of them, never both.
  const both = await Promise.all([tempo(94), tempo(95)].map((edit) => app.propose(song, [edit])));
  assert.deepEqual(new Set(both.map(({ status }) => status)), new Set(['waiting']));
  assert.equal(rows('draft').length, 2);

  // After the answer the next draft is a new one.
  for (const { id } of await drafts()) await answer(id);
  assert.equal(await waiting(), undefined);
  assert.equal((await app.propose(song, [tempo(96)])).status, 'waiting');
  assert.equal((await drafts()).length, 1);
});

test('drafts expire and belong to one account', async (t) => {
  const { app, browser, database, song, tempo, drafts, answer, rows } = await start(t);
  const { draft } = await app.propose(song, [tempo(91)]);
  const budi = browser();
  await budi.signIn('budi');
  assert.equal((await budi.send('GET', `/projects/${song}/drafts`)).status, 404);
  assert.equal((await answer(String(draft), budi)).status, 404);
  // The right account with the draft of another song changes nothing either.
  const own = await budi.createProject('own');
  await budi.send('POST', `/projects/${own}/drafts/${String(draft)}/answer`);
  assert.equal((await drafts()).length, 1);

  database.exec(`update draft set expiresAt = '2020-01-01T00:00:00.000Z'`);
  assert.deepEqual(await drafts(), []);
  assert.equal((await app.call('read_song', { song })).draft, undefined);
  assert.equal((await app.propose(song, [tempo(96)])).status, 'waiting');
  assert.equal(rows('draft').length, 1);
});
