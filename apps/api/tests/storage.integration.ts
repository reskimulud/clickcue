import assert from 'node:assert/strict';
import test from 'node:test';
import { StorageService } from '../src/accounts/storage.service.js';
import { setupProject } from './account-fixture.js';
import { attempt, mp3 } from './song-fixture.js';

test('two songs compete for the last bytes including history, pins and pending clips', async (t) => {
  const { a, b, db, id, path } = await setupProject(t);
  b.account = a.account;
  b.cookie = a.cookie;
  const second = (await b.send('/projects', { localId: 'second' })).json().id;
  const other = '/projects/' + second;
  const save = path + '/revisions';
  const first = attempt();
  const head = attempt(first.id);
  head.song.title = '歌';
  for (const edit of [first, head]) assert.equal((await a.send(save, edit)).statusCode, 200);
  await db.revision.update({
    where: { projectId_id: { projectId: id, id: first.id } },
    data: { sharedUntil: new Date(Date.now() + 86400000) },
  });
  const history = await db.revision.aggregate({ where: { projectId: id }, _sum: { size: true } });
  const mb = 1024 * 1024;
  for (let i = 0; i < 32; i++) {
    const size = i === 31 ? mb - history._sum.size! - 384 : mb;
    const upload = await a.send(path + '/clips', { base64: mp3(size, i) });
    assert.equal(upload.statusCode, 200);
  }

  const clip = { base64: mp3() };
  const results = await Promise.all([
    a.send(path + '/clips', clip),
    b.send(other + '/clips', clip),
  ]);
  const winner = results[0].statusCode === 200 ? path : other;
  assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 403]);
  assert.deepEqual(results.find((r) => r.statusCode === 403)!.json(), {
    code: 'STORAGE_QUOTA_EXCEEDED',
    limitBytes: 32 * mb,
    overByBytes: 384,
  });
  assert.equal((await b.send(winner + '/clips', clip)).statusCode, 200);
  assert.equal((await a.send(save, head)).statusCode, 200);
  const before = (await a.send(path)).json();
  const next = attempt(head.id);
  for (const edit of [next, attempt(first.id)]) {
    const rejected = await a.send(save, edit);
    assert.equal(rejected.statusCode, 403);
    assert.equal(rejected.json().code, 'STORAGE_QUOTA_EXCEEDED');
    assert.ok(rejected.json().overByBytes > 0);
  }
  assert.deepEqual((await a.send(path)).json(), before);
  assert.equal(await db.revision.count({ where: { projectId: id, keptUntil: { not: null } } }), 0);
  assert.equal(await db.clip.count({ where: { project: { userId: a.account } } }), 33);
  assert.equal((await a.send(path + '/delete', {})).statusCode, 200);
  assert.equal((await b.send(other + '/revisions', attempt())).statusCode, 200);
});

test('a sweep during a save skips its lock and later keeps the newly referenced clip', async (t) => {
  const { a, app, db, path, id, cleanup } = await setupProject(t);
  const payload = { base64: mp3() };
  const clips = path + '/clips';
  const { hash } = (await a.send(clips, payload)).json();
  const abandoned = (await a.send(clips, { base64: mp3(384, 1) })).json().hash;
  const renewed = { base64: mp3(384, 2) };
  const keep = (await a.send(clips, renewed)).json().hash;
  const fresh = (await a.send(clips, { base64: mp3(384, 3) })).json().hash;
  const hour = 3600000;
  await db.clip.updateMany({
    where: { projectId: id },
    data: { createdAt: new Date(Date.now() - 25 * hour) },
  });
  await db.clip.updateMany({
    where: { projectId: id, hash: fresh },
    data: { createdAt: new Date(Date.now() - 23 * hour) },
  });
  assert.equal((await a.send(clips, renewed)).json().hash, keep);

  const storage = app.get(StorageService);
  const check = storage.checkStorage.bind(storage);
  // Pause the real transaction after insert but before COMMIT. A different
  // connection still sees an abandoned clip unless it respects the project lock.
  const hook = t.mock.method(storage, 'checkStorage', async (...args: Parameters<typeof check>) => {
    await cleanup();
    await check(...args);
  });
  const edit = attempt('', { voice: hash });
  assert.equal((await a.send(path + '/revisions', edit)).statusCode, 200);
  assert.equal(hook.mock.callCount(), 1);
  assert.deepEqual((await a.send(clips + '/' + hash)).json(), payload);
  await cleanup();
  await cleanup();
  assert.equal((await a.send(clips + '/' + abandoned)).statusCode, 404);
  assert.equal((await a.send(clips + '/' + fresh)).statusCode, 200);
  assert.deepEqual((await a.send(clips + '/' + keep)).json(), renewed);
  assert.deepEqual((await a.send(clips + '/' + hash)).json(), payload);
  const missing = await a.send(path + '/revisions', attempt(edit.id, { voice: abandoned }));
  assert.deepEqual(missing.json(), { code: 'MISSING_CLIPS', missing: [abandoned] });
  assert.equal((await a.send(path)).json().head, edit.id);
});

test('history preserves both conflict sides and a shared snapshot until their own deadlines', async (t) => {
  const { a, db, id, path, cleanup } = await setupProject(t);
  const save = path + '/revisions';
  const audio = path + '/clips';
  const where = { projectId: id };
  const payloads = [1, 2, 3].map((seed) => ({ base64: mp3(384, seed) }));
  const hashes: string[] = [];
  for (const payload of payloads) hashes.push((await a.send(audio, payload)).json().hash);
  const shared = attempt('', { voice: hashes[0] });
  const head = attempt(shared.id, { voice: hashes[1] });
  const conflict = attempt(shared.id, { voice: hashes[2] });
  for (const edit of [shared, head]) assert.equal((await a.send(save, edit)).statusCode, 200);
  const start = Date.now();
  assert.equal((await a.send(save, conflict)).json().code, 'VERSION_CONFLICT');
  const pins = await db.revision.findMany({ where: { ...where, keptUntil: { not: null } } });
  assert.equal(pins.length, 2);
  for (const pin of pins) assert.ok(pin.keptUntil!.getTime() >= start + 30 * 86400000);
  await db.revision.updateMany({
    where: { ...where, id: shared.id },
    data: { sharedUntil: new Date(start + 90 * 86400000) },
  });
  await db.clip.updateMany({ where, data: { createdAt: new Date(0) } });

  // Seed older history without consuming a minute of HTTP requests.
  await db.revision.updateMany({ where, data: { createdAt: new Date(0) } });
  const rows = Array.from({ length: 50 }, (_, i) => {
    const { id, schema, parent, song, clips } = attempt(head.id);
    return {
      ...where,
      id,
      schema,
      parent,
      content: { song, clips },
      conflict: false,
      resolved: false,
      createdAt: new Date(i + 1),
    };
  });
  await db.revision.createMany({ data: rows });
  const next = attempt(head.id);
  assert.equal((await a.send(save, next)).statusCode, 200);
  assert.equal(await db.revision.count({ where }), 53);
  assert.equal((await a.send(save + '/' + rows[0].id)).statusCode, 404);
  await cleanup();
  for (const [i, edit] of [shared, head, conflict].entries()) {
    const read = (await a.send(save + '/' + edit.id)).json();
    assert.deepEqual(read.content.clips, edit.clips);
    assert.deepEqual((await a.send(audio + '/' + read.content.clips.voice)).json(), payloads[i]);
  }
  await db.revision.updateMany({
    where: { ...where, keptUntil: { not: null } },
    data: { keptUntil: new Date(0) },
  });
  await cleanup();
  assert.equal(await db.revision.count({ where }), 51);
  assert.equal(await db.clip.count({ where }), 1);
  assert.deepEqual((await a.send(audio + '/' + hashes[0])).json(), payloads[0]);
  await db.revision.updateMany({ where, data: { sharedUntil: null } });
  await cleanup();
  await cleanup();
  assert.equal(await db.revision.count({ where }), 50);
  assert.equal(await db.clip.count({ where }), 0);
  assert.equal((await a.send(path)).json().head, next.id);
});

test('project reads share an owner window across addresses and API instances', async (t) => {
  const { a, app, peer, path } = await setupProject(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 60000 });
  const read = (i: number) =>
    (i % 2 ? app : peer).inject({
      url: '/account' + path,
      remoteAddress: '203.0.113.' + (i + 1),
      headers: { cookie: a.cookie, 'x-clickcue-account': a.account },
    });
  const results = await Promise.all(Array.from({ length: 61 }, (_, i) => read(i)));
  assert.equal(results.filter((r) => r.statusCode === 200).length, 60);
  const limited = results.find((r) => r.statusCode === 429);
  assert.equal(limited?.headers['retry-after'], '60');
  assert.deepEqual(limited?.json(), { code: 'RATE_LIMIT' });
  t.mock.timers.tick(60000);
  assert.equal((await read(0)).statusCode, 200);
});
