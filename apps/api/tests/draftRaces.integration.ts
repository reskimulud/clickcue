import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { AccountDatabase } from '../src/accounts/account-database.js';
import { Browser, origin } from './account-fixture.js';
import { start } from './draft-fixture.js';
import { attempt } from './song-fixture.js';

function latch() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// Gate a single real Prisma query on the assistant's API instance. The owner's
// HTTP requests use a second Nest app and an independent pool on the same DB.
function gate(
  t: TestContext,
  { peer, db }: Awaited<ReturnType<typeof start>>,
  phase: 'prepare' | 'write',
) {
  const store = peer.get(AccountDatabase);
  const options = store.required;
  assert.notEqual(options.client, db);
  const paused = latch();
  const resume = latch();
  let first = true;
  async function pause() {
    if (!first) return;
    first = false;
    paused.resolve();
    await resume.promise;
  }
  const client = options.client.$extends({
    query: {
      revision: {
        async findUnique({ args, query }) {
          const row = await query(args);
          if (phase === 'prepare') await pause();
          return row;
        },
      },
      assistantDraft: {
        async upsert({ args, query }) {
          if (phase === 'write') await pause();
          return query(args);
        },
      },
    },
  });
  t.mock.getter(store, 'options', () => ({ ...options, client: client as unknown as typeof db }));
  t.after(() => resume.resolve());
  return { paused: paused.promise, resume: resume.resolve };
}

test(
  'retry A pauses, A is answered twice and B survives when A resumes',
  { timeout: 15000 },
  async (t) => {
    const ctx = await start(t);
    const { a, peer, propose, list, answer } = ctx;
    const first = await propose(91);
    const otherTab = new Browser(peer, origin);
    otherTab.cookie = a.cookie;
    otherTab.account = a.account;
    const hold = gate(t, ctx, 'prepare');
    const retry = propose(91);
    await hold.paused;
    const answers = await Promise.all([answer(first.draft), answer(first.draft, otherTab)]);
    assert.deepEqual(
      answers.map((r) => r.statusCode),
      [200, 200],
    );
    const newer = await propose(92);
    hold.resume();
    assert.deepEqual(await retry, { draft: first.draft, status: 'answered' });
    assert.equal(newer.status, 'waiting');
    assert.deepEqual(
      (await list()).map((d) => d.id),
      [newer.draft],
    );
  },
);

test('a head change during preparation prevents the final write', { timeout: 15000 }, async (t) => {
  const ctx = await start(t);
  const hold = gate(t, ctx, 'prepare');
  const pending = ctx.propose(100);
  await hold.paused;
  assert.equal((await ctx.a.send(ctx.path + '/revisions', attempt(ctx.version))).statusCode, 200);
  hold.resume();
  assert.deepEqual(await pending, { error: 'SONG_CHANGED' });
  assert.deepEqual(await ctx.list(), []);
});

test(
  'an answer waits behind the final proposal write and removes just that draft',
  { timeout: 15000 },
  async (t) => {
    const ctx = await start(t);
    const first = await ctx.propose(91);
    await ctx.propose(92);
    const hold = gate(t, ctx, 'write');
    const retry = ctx.propose(91);
    await hold.paused;
    const answering = ctx.answer(first.draft);
    // Observe the actual database lock wait instead of relying on a sleep.
    const deadline = Date.now() + 3000;
    let blocked = false;
    try {
      while (Date.now() < deadline) {
        const [row] = await ctx.db.$queryRaw<{ waiting: boolean }[]>`
       SELECT EXISTS(SELECT FROM pg_stat_activity WHERE datname=current_database()
        AND wait_event_type='Lock' AND query LIKE '%SELECT head FROM project WHERE id =%FOR UPDATE%') AS waiting`;
        if (row.waiting) {
          blocked = true;
          break;
        }
        await delay(10);
      }
    } finally {
      hold.resume();
    }
    assert.equal((await retry).status, 'waiting');
    assert.equal((await answering).statusCode, 200);
    assert.equal(blocked, true);
    assert.deepEqual(await ctx.list(), []);
    assert.equal((await ctx.propose(91)).status, 'answered');
  },
);

test('only the displayed digest is answered even if a newer draft is already waiting', async (t) => {
  const { propose, answer, list, db, id } = await start(t);
  const [a, copy] = await Promise.all([propose(94), propose(94)]);
  assert.deepEqual(a, copy);
  const where = { projectId: id };
  const original = await db.assistantDraft.findFirstOrThrow({ where });
  await propose(94);
  assert.deepEqual(await db.assistantDraft.findMany({ where }), [original]);
  const newer = await propose(97);
  await answer(a.draft);
  assert.equal((await propose(94)).status, 'answered');
  assert.deepEqual(
    (await list()).map((d) => d.id),
    [newer.draft],
  );
});

test(
  'disconnect during validation prevents a write through the old grant',
  { timeout: 15000 },
  async (t) => {
    const ctx = await start(t);
    const hold = gate(t, ctx, 'prepare');
    const pending = ctx.propose(99);
    await hold.paused;
    const [grant] = (await ctx.a.send('/assistants')).json();
    await ctx.a.send('/assistants/' + grant.id + '/delete', {});
    hold.resume();
    assert.deepEqual(await pending, { error: 'SONG_NOT_FOUND' });
    assert.deepEqual(await ctx.list(), []);
  },
);
