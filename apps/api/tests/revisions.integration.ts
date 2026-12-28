import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { AccountDatabase } from '../src/accounts/account-database.js';
import { Browser, fakeGoogle, settings, start } from './account-fixture.js';
import { attempt, mp3 } from './song-fixture.js';

async function setup(t: TestContext) {
  assert.ok(process.env.TEST_DATABASE_URL, 'Use a migrated disposable PostgreSQL database');
  t.mock.property(process, 'env', settings());
  t.mock.method(globalThis, 'fetch', fakeGoogle);
  const app = await start(t);
  const db = app.get(AccountDatabase).options!.client;
  const a = new Browser(app);
  const b = new Browser(await start(t));
  const names = [randomUUID(), randomUUID()];
  t.after(async () => {
    await db.user.deleteMany({ where: { email: { in: names.map((id) => id + '@example.test') } } });
    await db.$disconnect();
  });
  await a.login(names[0]);
  const { id } = (await a.send('/projects', { localId: 'local' })).json();
  assert.ok(id);
  return { a, b, db, id, path: '/projects/' + id, other: names[1] };
}

test('separate API pools serialize saves, retain the conflict and acknowledge exact retries', async (t) => {
  const { a, b, db, id, path } = await setup(t);
  b.cookie = a.cookie;
  b.account = a.account;
  const save = path + '/revisions';
  const base = attempt();
  assert.equal((await a.send(save, base)).statusCode, 200);
  const edits = [attempt(base.id), attempt(base.id)];
  const results = await Promise.all([a.send(save, edits[0]), b.send(save, edits[1])]);
  assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 409]);
  const [winner, loser] = results[0].statusCode === 200 ? edits : edits.reverse();
  for (const response of results) assert.equal(response.json().head, winner.id);
  assert.deepEqual((await b.send(save, winner)).json(), { head: winner.id });
  assert.deepEqual((await a.send(save, loser)).json(), {
    code: 'VERSION_CONFLICT',
    head: winner.id,
  });
  const reused = await a.send(save, { ...winner, song: loser.song });
  assert.equal(reused.json().code, 'VERSION_ID_REUSED');
  const info = (await a.send(path)).json();
  assert.equal(info.head, winner.id);
  assert.equal(info.title, winner.song.title);
  assert.equal(info.revisions.length, 3);
  assert.deepEqual(
    info.revisions
      .filter((r: { conflict: boolean }) => r.conflict)
      .map((r: { id: string }) => r.id),
    [loser.id],
  );
  const read = await a.send(save + '/' + loser.id);
  assert.deepEqual(read.json().content, { song: loser.song, clips: {} });
  assert.equal(await db.revision.count({ where: { projectId: id, keptUntil: { not: null } } }), 2);
  const next = attempt(winner.id);
  assert.equal((await a.send(save, { ...next, resolved: true })).statusCode, 200);
  assert.deepEqual((await b.send(save, winner)).json(), { head: next.id });
  assert.equal(await db.revision.count({ where: { projectId: id } }), 4);
  await db.project.update({ where: { id }, data: { schema: 2 } });
  assert.equal((await b.send(save, attempt(next.id))).json().code, 'OUTDATED');
});

test('a failed revision insert rolls back the preceding head and title update', async (t) => {
  const { a, db, path } = await setup(t);
  const save = path + '/revisions';
  const base = attempt();
  await a.send(save, base);
  const before = (await a.send(path)).json();
  const next = attempt(base.id);
  // Only this fixture's generated UUID can trip the database constraint.
  await db.$executeRawUnsafe(`ALTER TABLE "revision" ADD CONSTRAINT "fail_song_fixture"
    CHECK ("id" <> '${next.id}') NOT VALID`);
  try {
    const result = await a.send(save, next);
    assert.equal(result.statusCode, 503);
    assert.deepEqual(result.json(), { code: 'ACCOUNT_UNAVAILABLE' });
    assert.deepEqual((await a.send(path)).json(), before);
  } finally {
    await db.$executeRawUnsafe('ALTER TABLE "revision" DROP CONSTRAINT "fail_song_fixture"');
  }
  assert.equal((await a.send(save, next)).statusCode, 200);
});

test('clips and versions are private, sanitized, deduplicated and deleted with their owner', async (t) => {
  const { a, b, other, db, path, id } = await setup(t);
  await b.login(other);
  const data = { base64: mp3(1024 * 1024) };
  const clipPath = path + '/clips';
  const upload = await a.send(clipPath, data);
  assert.equal(upload.statusCode, 200, upload.body.slice(0, 120));
  const { hash } = upload.json();
  assert.equal((await a.send(clipPath, data)).json().hash, hash);
  const where = { projectId: id };
  assert.equal(await db.clip.count({ where }), 1);
  const input = attempt('', { voice: hash });
  Object.assign(input.song, { undo: ['PRIVATE'], waveform: 'PRIVATE', language: 'PRIVATE' });
  Object.assign(input.song.references[0], {
    name: 'C:\\PRIVATE\\reference.wav',
    handle: 'PRIVATE',
    bytes: 'PRIVATE',
  });
  const save = path + '/revisions';
  const missing = 'a'.repeat(64);
  const rejected = await a.send(save, attempt('', { voice: missing }));
  assert.deepEqual(rejected.json(), { code: 'MISSING_CLIPS', missing: [missing] });
  assert.equal((await a.send(save, input)).statusCode, 200);
  const row = await db.revision.findFirstOrThrow({ where });
  assert.doesNotMatch(JSON.stringify(row), /PRIVATE/);
  const read = save + '/' + input.id;
  const audio = clipPath + '/' + hash;
  assert.equal((await a.send(read)).json().content.song.references[0].name, 'reference.wav');
  assert.deepEqual((await a.send(audio)).json(), data);
  const second = (await b.send('/projects', { localId: 'local' })).json();
  assert.notEqual(id, second.id);
  const inaccessible = await b.send('/projects/' + second.id + '/revisions', input);
  assert.equal(inaccessible.json().code, 'MISSING_CLIPS');
  const owner = b.account;
  for (const [url, body] of [
    [path],
    [read],
    [audio],
    [save, input],
    [clipPath, data],
    [path + '/delete', {}],
  ] as const) {
    assert.equal((await b.send(url, body)).statusCode, 404);
    b.account = a.account;
    assert.equal((await b.send(url, body)).statusCode, 409);
    b.account = owner;
  }
  assert.equal((await a.send(path + '/delete', {})).statusCode, 200);
  assert.equal(await db.revision.count({ where }), 0);
  assert.equal(await db.clip.count({ where }), 0);
  assert.equal((await a.send(save, input)).statusCode, 404);
  const copy = '/projects/' + second.id;
  await b.send(copy + '/clips', data);
  assert.equal((await b.send(copy + '/revisions', input)).statusCode, 200);
  assert.equal((await b.send('/delete-user', {})).statusCode, 200);
  assert.equal(await db.revision.count({ where: { projectId: second.id } }), 0);
  assert.equal(await db.clip.count({ where: { projectId: second.id } }), 0);
});

test('twenty full clips fit one version, an additional byte budget violation leaves its head intact', async (t) => {
  const { a, db, path, id } = await setup(t);
  const clips: Record<string, string> = {};
  for (let i = 0; i < 20; i++) {
    const upload = await a.send(path + '/clips', { base64: mp3(1024 * 1024, i) });
    assert.equal(upload.statusCode, 200);
    clips['voice' + i] = upload.json().hash;
  }
  const base = attempt('', clips);
  const save = path + '/revisions';
  assert.equal((await a.send(save, base)).statusCode, 200);
  const extra = await a.send(path + '/clips', { base64: mp3() });
  const over = attempt(base.id, { ...clips, extra: extra.json().hash });
  const rejected = await a.send(save, over);
  assert.equal(rejected.statusCode, 413);
  assert.equal(rejected.json().code, 'SONG_TOO_LARGE');
  assert.equal((await a.send(path)).json().head, base.id);
  assert.equal(await db.revision.count({ where: { projectId: id } }), 1);
});
