import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { setupProject } from './account-fixture.js';
import { attempt, mp3 } from './song-fixture.js';

const day = 86400000;
const missing = { code: 'SHARE_NOT_FOUND' };

async function fixture(t: TestContext) {
  const base = await setupProject(t);
  const { a, peer, path } = base;
  process.env.SHARING_ENABLED = 'true';
  const audio = { base64: mp3() };
  const { hash } = (await a.send(path + '/clips', audio)).json();
  const first = attempt('', { voice: hash });
  assert.equal((await a.send(path + '/revisions', first)).statusCode, 200);
  const links = path + '/shares';
  async function create(days?: number) {
    const result = await a.send(links, { revision: first.id, days });
    assert.equal(result.statusCode, 200);
    const link = result.json<{ id: string; code: string; createdAt: string; expiresAt: string }>();
    assert.equal(Date.parse(link.expiresAt) - Date.parse(link.createdAt), (days ?? 30) * day);
    return link;
  }
  async function read(code: string, clip?: string) {
    const result = await peer.inject({
      url: '/account/shared' + (clip ? '/clips/' + clip : ''),
      headers: { 'x-clickcue-share': code },
    });
    assert.equal(result.headers['cache-control'], 'private, no-store');
    assert.equal(result.headers['referrer-policy'], 'no-referrer');
    assert.equal(result.cookies.length, 0);
    return result;
  }
  async function gone(code: string) {
    for (const key of [undefined, hash]) {
      const response = await read(code, key);
      assert.equal(response.statusCode, 404);
      assert.deepEqual(response.json(), missing);
    }
  }
  return { ...base, audio, hash, first, links, create, read, gone };
}

test('a signed-out reader sees only the chosen version and its clips, even after subsequent edits', async (t) => {
  const { a, b, db, id, other, path, hash, audio, first, links, create, read, gone } =
    await fixture(t);
  const later = (await a.send(path + '/clips', { base64: mp3(384, 1) })).json().hash;
  const next = attempt(first.id, { voice: later });
  assert.equal((await a.send(path + '/revisions', next)).statusCode, 200);
  const { code, ...summary } = await create();
  assert.match(code, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(summary.id, createHash('sha256').update(code).digest('hex'));
  const row = await db.share.findUniqueOrThrow({ where: { id: summary.id } });
  assert.deepEqual(JSON.parse(JSON.stringify(row)), {
    ...summary,
    projectId: id,
    revisionId: first.id,
  });
  assert.deepEqual((await a.send(links)).json(), [summary]);

  const revoke = links + '/' + summary.id + '/delete';
  const input = { revision: first.id };
  for (const status of [401, 404]) {
    if (status === 404) await b.login(other);
    assert.equal((await b.send(links, input)).statusCode, status);
    assert.equal((await b.send(links)).statusCode, status);
    assert.equal((await b.send(revoke, {})).statusCode, status);
  }
  const second = (await a.send('/projects', { localId: 'second' })).json().id;
  assert.equal((await a.send('/projects/' + second + '/shares', input)).statusCode, 404);
  await a.send('/projects/' + second + '/shares/' + summary.id + '/delete', {});
  assert.equal((await a.send('/sign-out', {})).statusCode, 200);
  await gone('z'.repeat(32));
  await gone(summary.id);
  assert.deepEqual((await read(code)).json(), {
    schema: first.schema,
    expiresAt: summary.expiresAt,
    content: { song: first.song, clips: first.clips },
  });
  assert.deepEqual((await read(code, hash)).json(), audio);
  assert.deepEqual((await read(code, later)).json(), missing);
  assert.equal((await a.send(revoke, {})).statusCode, 401);
});

test('concurrent API instances cannot create a 21st active link and an expired slot is reusable', async (t) => {
  const { a, b, first, links, db, id, create, gone } = await fixture(t);
  b.account = a.account;
  b.cookie = a.cookie;
  const original = await create(7);
  for (let i = 1; i < 19; i++) await create();
  const results = await Promise.all(
    [a, b].map((browser) => browser.send(links, { revision: first.id, days: 90 })),
  );
  assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 403]);
  assert.deepEqual(results.find((r) => r.statusCode === 403)!.json(), { code: 'TOO_MANY_LINKS' });
  assert.equal(await db.share.count({ where: { projectId: id } }), 20);
  await db.share.update({ where: { id: original.id }, data: { expiresAt: new Date(0) } });
  await gone(original.code);
  assert.equal((await a.send(links)).json().length, 19);
  await create();
  assert.equal((await a.send(links)).json().length, 20);
});

test('longest active deadline wins past 50 versions, then daily cleanup frees the revision and MP3 without a save', async (t) => {
  const { a, db, id, path, links, create, hash, audio, first, read, gone, cleanup } =
    await fixture(t);
  const long = await create(90);
  const short = await create(7);
  const where = { projectId: id };
  const key = { projectId_id: { ...where, id: first.id } };
  const pin = async () =>
    (await db.revision.findUniqueOrThrow({ where: key })).sharedUntil?.toISOString();
  assert.equal(await pin(), long.expiresAt);
  const revoke = links + '/' + long.id + '/delete';
  assert.equal((await a.send(revoke, {})).statusCode, 200);
  await gone(long.code);
  assert.equal(await pin(), short.expiresAt);
  await db.clip.updateMany({ where, data: { createdAt: new Date(0) } });
  await db.revision.update({ where: key, data: { createdAt: new Date(0) } });
  const history = Array.from({ length: 50 }, () => {
    const { id, schema, song, clips, parent } = attempt(first.id);
    return {
      ...where,
      id,
      schema,
      parent,
      content: { song, clips },
      conflict: false,
      resolved: false,
    };
  });
  await db.revision.createMany({ data: history });
  assert.equal((await a.send(path + '/revisions', attempt(first.id))).statusCode, 200);
  await cleanup();
  assert.equal(await db.revision.count({ where }), 51);
  assert.deepEqual((await read(short.code, hash)).json(), audio);
  assert.deepEqual((await read(short.code)).json().content.song, first.song);
  await db.share.update({ where: { id: short.id }, data: { expiresAt: new Date(0) } });
  await gone(short.code);
  process.env.SHARING_ENABLED = 'false';
  await cleanup();
  await cleanup();
  assert.equal(await db.share.count({ where }), 0);
  assert.equal(await db.revision.count({ where }), 50);
  assert.equal(await db.clip.count({ where }), 0);
});

test('daily cleanup visits small projects even without old clips or a full history', async (t) => {
  const { db, create, first, id, cleanup } = await fixture(t);
  const link = await create();
  await db.share.update({ where: { id: link.id }, data: { expiresAt: new Date(0) } });
  await cleanup();
  const where = { projectId_id: { projectId: id, id: first.id } };
  assert.equal((await db.revision.findUniqueOrThrow({ where })).sharedUntil, null);
  assert.equal(await db.share.count({ where: { projectId: id } }), 0);
});

for (const action of ['revoke', 'project', 'account'] as const) {
  test(action + ' invalidates both read endpoints immediately', async (t) => {
    const { a, db, id, path, links, first, create, gone, read } = await fixture(t);
    const link = await create();
    assert.equal((await read(link.code)).statusCode, 200);
    const routes = {
      revoke: links + '/' + link.id + '/delete',
      project: path + '/delete',
      account: '/delete-user',
    };
    assert.equal((await a.send(routes[action], {})).statusCode, 200);
    await gone(link.code);
    assert.equal(await db.share.count({ where: { projectId: id } }), 0);
    if (action === 'revoke') {
      const where = { projectId_id: { projectId: id, id: first.id } };
      assert.equal((await db.revision.findUniqueOrThrow({ where })).sharedUntil, null);
    }
  });
}

test('disabling sharing preserves sync, existing links and owner control after re-enabling', async (t) => {
  const { a, path, links, create, read } = await fixture(t);
  const link = await create();
  process.env.SHARING_ENABLED = 'false';
  assert.equal((await read(link.code)).statusCode, 404);
  assert.equal((await a.send(links)).statusCode, 404);
  assert.equal((await a.send(links, { revision: randomUUID() })).statusCode, 404);
  assert.equal((await a.send(path)).statusCode, 200);
  process.env.SHARING_ENABLED = 'true';
  process.env.SYNC_ENABLED = 'false';
  assert.equal((await read(link.code)).statusCode, 200);
  assert.equal((await a.send(links + '/' + link.id + '/delete', {})).statusCode, 200);
});

test('two API instances enforce independent per-address and per-link windows across song and clip requests', async (t) => {
  const { app, peer, db, hash, create } = await fixture(t);
  const link = await create();
  const other = await create();
  const address = '203.0.113.11';
  const second = '203.0.113.12';
  const now = Date.now() + 60000;
  t.mock.timers.enable({ apis: ['Date'], now });
  const read = (code: string, ip: string, clip = false) =>
    (clip ? peer : app).inject({
      url: '/account/shared' + (clip ? '/clips/' + hash : ''),
      remoteAddress: ip,
      headers: { 'x-clickcue-share': code },
    });
  assert.equal((await read(link.code, address)).statusCode, 200);
  // Advance the real counters to their limits without hundreds of extra requests.
  const fill = (scope: string, key: string, count: number) => {
    const id = createHmac('sha256', process.env.AUTH_SECRET!)
      .update(scope + ':' + Math.floor(now / 60000) + ':' + key)
      .digest('hex');
    return db.accountLimit.update({ where: { id }, data: { count } });
  };
  await fill('shareLink', link.id, 600);
  assert.equal((await read(link.code, second, true)).statusCode, 429);
  assert.equal((await read(other.code, second, true)).statusCode, 200);
  await fill('shareAddress', address, 300);
  assert.equal((await read(other.code, address, true)).statusCode, 429);
  t.mock.timers.tick(60000);
  assert.equal((await read(link.code, address, true)).statusCode, 200);
});
