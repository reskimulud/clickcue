import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import type { DBAdapter } from 'better-auth';
import { proposeDraft } from '../src/drafts';
import type { Change } from '../src/draftSchema';
import type { Project } from '../src/revisions';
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
  // The answer keeps nothing of what the draft said.
  assert.deepEqual(rows('draft'), []);
  assert.deepEqual(Object.keys(rows('answer')[0]).sort(), ['expiresAt', 'id', 'projectId']);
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

test('an answer to a draft that was replaced on the way counts as well', async (t) => {
  const { app, song, tempo, drafts, answer } = await start(t);
  const seen = await app.propose(song, [tempo(91)]);
  const newer = await app.propose(song, [tempo(92)]);
  await answer(String(seen.draft));
  assert.equal((await app.propose(song, [tempo(91)])).status, 'answered');
  assert.deepEqual(
    (await drafts()).map(({ id }) => id),
    [newer.draft],
  );
});

test('a request that is still running cannot undo an answer', async (t) => {
  const { adapter, ani, app, rows, song, section, tempo, drafts, answer } = await start(t);
  const database = adapter as unknown as DBAdapter;
  const [{ clientId }] = rows('assistant') as { clientId: string }[];
  const [project] = await database.findMany<Project>({ model: 'project' });
  /** Repeats a draft and does something else once the request reads `model`. */
  async function retry(model: string, bpm: number, work: () => unknown, id = section) {
    const { head } = await read(ani, song);
    const paused = <T extends Pick<DBAdapter, 'findOne'>>(source: T): T => ({
      ...source,
      findOne: async (query: Parameters<DBAdapter['findOne']>[0]) => {
        const row = await source.findOne(query);
        if (query.model === model) await work();
        return row;
      },
    });
    const slow = {
      ...paused(database),
      transaction: ((run) =>
        database.transaction((tx) => run(paused(tx)))) as DBAdapter['transaction'],
    };
    const assistant = { clientId, name: 'Assistant' };
    const input = { version: head, changes: [{ ...tempo(bpm), id }] };
    return proposeDraft(slow, { ...project, head }, assistant, input);
  }
  const once = (work: () => Promise<unknown>) => {
    let running: Promise<unknown> | undefined;
    return () => (running ??= work());
  };
  const waiting = async () => (await drafts()).map(({ changes }) => changes);

  // Rejected, and a newer draft arrived, while the song was being read.
  const first = await app.propose(song, [tempo(91)]);
  const reject = once(async () => {
    await answer(String(first.draft));
    await app.propose(song, [tempo(92)]);
  });
  assert.equal((await retry('revision', 91, reject)).status, 'answered');
  assert.deepEqual(await waiting(), [[tempo(92)]]);

  // Accepted, so the song has a new version as well.
  const [second] = await drafts();
  const accept = once(async () => {
    const { head } = await read(ani, song);
    await ani.save(song, version({ parent: head }));
    await answer(second.id);
  });
  assert.equal((await retry('revision', 92, accept)).status, 'answered');
  assert.deepEqual(await waiting(), []);

  // Rejected between the last look and storing the draft. The answer waits its turn.
  const { sections } = await app.call('read_song', { song });
  const { id } = (sections as { id: string }[])[0];
  const third = { ...tempo(93), id };
  const { draft } = await app.propose(song, [third]);
  let looks = 0;
  let late: Promise<Response> | undefined;
  const between = async () => {
    if (++looks !== 2) return;
    late = answer(String(draft));
    await delay(50);
  };
  await retry('answer', 93, between, id);
  assert.equal((await late!).status, 200);
  assert.deepEqual(await waiting(), []);
  assert.equal((await app.propose(song, [third])).status, 'answered');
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
  assert.equal((await answer('made-up')).status, 404);
  assert.equal((await drafts()).length, 1);

  database.exec(`update draft set expiresAt = '2020-01-01T00:00:00.000Z'`);
  assert.deepEqual(await drafts(), []);
  assert.equal((await app.call('read_song', { song })).draft, undefined);
  assert.equal((await app.propose(song, [tempo(96)])).status, 'waiting');
  assert.equal(rows('draft').length, 1);

  // An answer is forgotten after the same time.
  const [{ id }] = await drafts();
  await answer(id);
  assert.equal((await app.propose(song, [tempo(96)])).status, 'answered');
  database.exec(`update answer set expiresAt = '2020-01-01T00:00:00.000Z'`);
  assert.equal((await app.propose(song, [tempo(96)])).status, 'waiting');
  assert.deepEqual(rows('answer'), []);
});
