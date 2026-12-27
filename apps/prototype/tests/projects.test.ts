import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { inspect } from 'node:util';
import { NodeSqliteDialect } from '@better-auth/kysely-adapter/node-sqlite-dialect';
import { defaultCue } from '../../web/src/lib/types';
import { createAccounts } from '../src/accounts';
import { SONG_SCHEMA } from '../src/songPayload';
import { origin, startAccounts, version, type Browser } from './browser';
import { googleClient } from './google';

const DAY = 24 * 60 * 60_000;
type Project = { head: string; revisions: { id: string; conflict: boolean }[] };

async function read(browser: Browser, id: string) {
  return (await (await browser.send('GET', `/projects/${id}`)).json()) as Project;
}
async function answer(request: Promise<Response>) {
  const response = await request;
  const { code, head, missing } = (await response.json()) as Record<string, unknown>;
  return { status: response.status, code, head, missing };
}
const mp3 = (seed: number) => Buffer.from([0xff, 0xf3, 0x44, seed]).toString('base64');
const saveClip = async (browser: Browser, id: string, seed: number) =>
  (
    (await (await browser.send('POST', `/projects/${id}/clips`, { base64: mp3(seed) })).json()) as {
      hash: string;
    }
  ).hash;

/** A version whose only cue uses the given recording. */
function spoken(hash: string, changes: object = {}) {
  const { song } = version();
  const cue = { ...defaultCue(song.sections[0].id), text: 'Reff', audioKey: 'voice' };
  return version({ song: { ...song, cues: [cue] }, clips: { voice: hash }, ...changes });
}

test('only the owner can reach a project, its versions and its audio', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const [ani, budi, visitor] = [browser(), browser(), browser()];
  await ani.signIn('ani');
  await budi.signIn('budi');
  // Both opened the same .mcue file, so both hold the same local id.
  const first = await ani.createProject('shared-song');
  const second = await budi.createProject('shared-song');
  assert.notEqual(first, second);
  assert.deepEqual(await ani.projects(), ['shared-song']);
  const hash = await saveClip(ani, first, 1);
  const { head } = await read(ani, first);

  const requests = [
    ['GET', ''],
    ['GET', `/revisions/${head}`],
    ['GET', `/clips/${hash}`],
    ['POST', '/revisions', version({ parent: head })],
    ['POST', '/clips', { base64: mp3(2) }],
    ['POST', '/delete'],
  ] as const;
  for (const [method, path, body] of requests) {
    const send = (who: Browser, id: string, from = origin) =>
      who.send(method, `/projects/${id}${path}`, body, from);
    assert.equal((await send(visitor, first)).status, 401, path);
    const foreign = await send(budi, first);
    const missing = await send(budi, 'missing');
    assert.deepEqual([foreign.status, await foreign.json()], [404, await missing.json()], path);
    if (method === 'POST')
      assert.equal((await send(ani, first, 'https://evil.test')).status, 403, path);
  }
  assert.equal((await read(ani, first)).head, head);

  // An owner or id sent by the client is ignored.
  const forged = { localId: 'forged', userId: ani.account, id: first };
  assert.notEqual(
    ((await (await budi.send('POST', '/projects', forged)).json()) as { id: string }).id,
    first,
  );
  assert.ok(
    rows('project').every(({ localId, userId }) => localId !== 'forged' || userId === budi.account),
  );
  for (const localId of ['', 7, 'x'.repeat(129), undefined])
    assert.equal((await ani.send('POST', '/projects', { localId })).status, 422);
});

test('a request for another account is refused', async (t) => {
  const browser = (await startAccounts(t)).browser();
  await browser.signIn('ani');
  const ani = browser.account;
  await browser.signIn('budi');
  // A tab that still shows Ani's account shares its cookies with this one.
  browser.account = ani;
  for (const [method, path] of [
    ['GET', '/projects'],
    ['POST', '/projects'],
  ])
    assert.deepEqual(await answer(browser.send(method, path, { localId: 'a' })), {
      ...{ status: 409, code: 'ACCOUNT_CHANGED', head: undefined, missing: undefined },
    });
});

test('a version is current only when it was edited from the current one', async (t) => {
  const browser = (await startAccounts(t)).browser();
  await browser.signIn('ani');
  const id = await browser.createProject('song');
  const { head: first } = await read(browser, id);
  const [laptop, tablet] = [version({ parent: first }), version({ parent: first })];

  // Both arrive at the same moment.
  const answers = await Promise.all([
    answer(browser.save(id, laptop)),
    answer(browser.save(id, tablet)),
  ]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409]);
  const [winner, loser] = answers[0].status === 200 ? [laptop, tablet] : [tablet, laptop];
  assert.ok(answers.every(({ head }) => head === winner.id));

  // Repeating either request changes nothing and gives the same answer.
  assert.equal((await answer(browser.save(id, winner))).status, 200);
  assert.equal((await answer(browser.save(id, loser))).code, 'VERSION_CONFLICT');
  const project = await read(browser, id);
  assert.equal(project.head, winner.id);
  assert.deepEqual(
    project.revisions.map((item) => [item.id, item.conflict]).sort(),
    [
      [first, false],
      [winner.id, false],
      [loser.id, true],
    ].sort(),
  );
  const lost = await browser.send('GET', `/projects/${id}/revisions/${loser.id}`);
  assert.deepEqual(((await lost.json()) as { content: { song: object } }).content.song, loser.song);
});

test('a save that fails halfway changes nothing', async (t) => {
  const log = t.mock.method(console, 'error', () => undefined);
  const { browser, database } = await startAccounts(t);
  const ani = browser();
  await ani.signIn('ani');
  const id = await ani.createProject('song');
  const before = await read(ani, id);
  database.exec(
    `create trigger fail before insert on revision begin select raise(abort, 'x'); end`,
  );
  const next = version({ parent: before.head });
  assert.equal((await ani.save(id, next)).status, 500);
  // The log names the failure without quoting the song.
  const logged = inspect(
    log.mock.calls.map((call) => call.arguments),
    { depth: null },
  );
  assert.match(logged, /SQLITE/);
  assert.ok(!logged.includes(next.song.title) && !logged.includes(next.song.sections[0].id));
  database.exec('drop trigger fail');
  assert.deepEqual(await read(ani, id), before);
  assert.equal((await ani.save(id, next)).status, 200);
});

test('accounts do not start on a database without transactions', async () => {
  const dialect = new NodeSqliteDialect({ database: new DatabaseSync(':memory:') });
  const secret = randomBytes(32).toString('hex');
  const settings = { baseURL: origin, secret, google: googleClient };
  const database = { dialect, type: 'sqlite' } as const;
  await assert.rejects(createAccounts({ ...settings, database }), /transactions/);
  await createAccounts({ ...settings, database: { ...database, transaction: true } });
});

test('an outdated app cannot save over a newer song', async (t) => {
  const { browser, database } = await startAccounts(t);
  const ani = browser();
  await ani.signIn('ani');
  const id = await ani.createProject('song');
  const { head: parent } = await read(ani, id);
  const newer = version({ parent, schema: SONG_SCHEMA + 1 });
  assert.equal((await answer(ani.save(id, newer))).code, 'OUTDATED');
  database.exec(`update project set schema = ${SONG_SCHEMA + 1}`);
  assert.equal((await answer(ani.save(id, version({ parent })))).code, 'OUTDATED');
  assert.equal((await read(ani, id)).head, parent);
});

test('songs and recordings are checked before they are stored', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const ani = browser();
  await ani.signIn('ani');
  const id = await ani.createProject('song');
  const { head: parent } = await read(ani, id);
  const { song } = version();
  const wide = {
    ...song,
    cues: Array(4000).fill({ ...defaultCue(song.sections[0].id), text: 'x'.repeat(300) }),
  };
  for (const [changes, code] of [
    [{ id: 'short' }, 'INVALID_SONG'],
    [{ song: undefined }, 'INVALID_SONG'],
    [{ clips: 'none' }, 'INVALID_SONG'],
    [{ song: { ...song, sections: [] } }, 'INVALID_SONG'],
    [{ song: wide }, 'SONG_TOO_LARGE'],
  ] as const)
    assert.equal((await answer(ani.save(id, version({ parent, ...changes })))).code, code);

  const wav = Buffer.from('RIFF....WAVEfmt ').toString('base64');
  for (const base64 of [wav, 7, undefined])
    assert.equal(
      (await answer(ani.send('POST', `/projects/${id}/clips`, { base64 }))).code,
      'INVALID_CLIP',
    );

  const hash = 'c'.repeat(64);
  const missing = await answer(ani.save(id, spoken(hash, { parent })));
  assert.deepEqual([missing.code, missing.missing], ['MISSING_CLIPS', [hash]]);
  assert.equal((await read(ani, id)).head, parent);

  const secret = {
    ...song,
    device: 'PRIVATE',
    references: [{ sha256: 'f', name: '/PRIVATE/a.wav' }],
  };
  assert.equal((await ani.save(id, version({ parent, song: secret }))).status, 200);
  assert.doesNotMatch(JSON.stringify(rows('revision')), /PRIVATE/);
});

test('old versions and unused recordings expire, conflicts stay for 30 days', async (t) => {
  const { browser, rows } = await startAccounts(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const ani = browser();
  await ani.signIn('ani');
  const id = await ani.createProject('song');
  const hash = await saveClip(ani, id, 1);
  const first = await read(ani, id);
  const lost = version({ parent: 'stale' });
  assert.equal((await ani.save(id, lost)).status, 409);

  let parent = first.head;
  async function save(changes: object = {}) {
    t.mock.timers.tick(1000);
    const next = version({ parent, ...changes });
    assert.equal((await ani.save(id, next)).status, 200);
    return (parent = next.id);
  }
  const overridden = parent;
  const withAudio = spoken(hash, { parent, resolved: true });
  t.mock.timers.tick(1000);
  assert.equal((await ani.save(id, withAudio)).status, 200);
  parent = withAudio.id;
  for (let i = 0; i < 49; i++) await save();
  assert.equal(rows('clip').length, 1);

  await save();
  let kept = (await read(ani, id)).revisions.map((item) => item.id);
  assert.equal(kept.length, 52);
  assert.ok(kept.includes(lost.id) && kept.includes(overridden) && !kept.includes(withAudio.id));
  assert.equal(rows('clip').length, 0);

  await ani.signIn('ani');
  t.mock.timers.tick(29 * DAY);
  await save();
  assert.ok((await read(ani, id)).revisions.some((item) => item.id === lost.id));
  await ani.signIn('ani');
  t.mock.timers.tick(DAY);
  await save();
  kept = (await read(ani, id)).revisions.map((item) => item.id);
  assert.equal(kept.length, 50);
  assert.ok(kept.includes(parent) && !kept.includes(lost.id));
});

test('deleting a cloud copy removes its versions and audio, and a limit applies', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const [ani, budi] = [browser(), browser()];
  await ani.signIn('ani');
  await budi.signIn('budi');
  await budi.createProject('kept');
  const id = await ani.createProject('song');
  await saveClip(ani, id, 1);
  assert.equal((await ani.send('POST', `/projects/${id}/delete`)).status, 200);
  assert.deepEqual(await ani.projects(), []);
  assert.deepEqual([rows('clip').length, rows('revision').length], [0, 1]);
  assert.equal((await ani.send('GET', `/projects/${id}`)).status, 404);

  for (let i = 0; i < 50; i++) await ani.send('POST', '/projects', { localId: `song-${i}` });
  assert.equal(
    (await answer(ani.send('POST', '/projects', { localId: 'more' }))).code,
    'TOO_MANY_SONGS',
  );
  assert.equal((await ani.send('POST', '/projects', { localId: 'song-1' })).status, 200);
  assert.deepEqual(await budi.projects(), ['kept']);
});
