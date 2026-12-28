import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, origin, read, saveClip, spoken, startAccounts, version } from './browser';
import type { Browser } from './browser';

const DAY = 24 * 60 * 60_000;
type Share = { code: string; id: string; expiresAt: string };

/** Creates a link to one version, by default the current one. */
async function share(browser: Browser, id: string, revision?: string, days: unknown = 30) {
  const body = { revision: revision ?? (await read(browser, id)).head, days };
  const response = await browser.send('POST', `/projects/${id}/shares`, body);
  assert.equal(response.status, 200);
  return (await response.json()) as Share;
}

/** Opens a link the way a page without an account does. */
const open = (browser: Browser, code: string, path = '') =>
  browser.fetch(`/account/shared${path}`, { headers: { 'x-clickcue-share': code } });
const gone = { status: 404, code: 'SHARE_NOT_FOUND', head: undefined, missing: undefined };

test('a link shows one version to anyone who has it and nothing else', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const [ani, budi, visitor] = [browser(), browser(), browser()];
  await ani.signIn('ani');
  await budi.signIn('budi');
  const id = await ani.createProject('song');
  const { head: parent } = await read(ani, id);
  const [hash, other] = [await saveClip(ani, id, 1), await saveClip(ani, id, 2)];
  const sent = spoken(hash, { parent });
  assert.equal((await ani.save(id, sent)).status, 200);
  const { code, expiresAt } = await share(ani, id);
  // Later work on the song stays private, including its new recording.
  const later = spoken(other, { parent: sent.id });
  assert.equal((await ani.save(id, later)).status, 200);

  for (const who of [visitor, budi, ani]) {
    const response = await open(who, code);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), {
      ...{ schema: sent.schema, expiresAt, content: { song: sent.song, clips: { voice: hash } } },
    });
    const clip = await open(who, code, `/clips/${hash}`);
    assert.equal(clip.headers.get('cache-control'), 'no-store');
    assert.equal(clip.status, 200);
    assert.equal((await answer(open(who, code, `/clips/${other}`))).code, 'CLIP_NOT_FOUND');
  }

  // Without the link an account does not help, and the link opens no project.
  for (const wrong of ['', 'guess', id, rows('share')[0].id as string])
    assert.deepEqual(await answer(open(budi, wrong)), gone, wrong);
  assert.equal((await visitor.send('GET', `/projects/${id}`)).status, 401);
  assert.equal((await budi.send('GET', `/projects/${id}/clips/${hash}`)).status, 404);
  // The database alone does not open the link.
  assert.ok(!JSON.stringify(['share', 'revision', 'project'].map(rows)).includes(code));
});

test('only the owner can create, list and revoke links', async (t) => {
  const { browser } = await startAccounts(t);
  const [ani, budi, visitor] = [browser(), browser(), browser()];
  await ani.signIn('ani');
  await budi.signIn('budi');
  const id = await ani.createProject('song');
  const own = await budi.createProject('song');
  const { head: revision } = await read(ani, id);
  const { code, id: link } = await share(ani, id);

  const requests = [
    ['GET', '/shares'],
    ['POST', '/shares', { revision, days: 30 }],
    ['POST', `/shares/${link}/delete`],
  ] as const;
  for (const [method, path, body] of requests) {
    const send = (who: Browser, from = origin) =>
      who.send(method, `/projects/${id}${path}`, body, from);
    assert.equal((await send(visitor)).status, 401, path);
    assert.equal((await answer(send(budi))).code, 'PROJECT_NOT_FOUND', path);
    if (method === 'POST') assert.equal((await send(ani, 'https://evil.test')).status, 403, path);
  }
  // Another owner's project does not reach this link or version either.
  await budi.send('POST', `/projects/${own}/shares/${link}/delete`);
  const foreign = { revision, days: 30 };
  assert.equal(
    (await answer(budi.send('POST', `/projects/${own}/shares`, foreign))).code,
    'REVISION_NOT_FOUND',
  );
  assert.equal((await open(visitor, code)).status, 200);

  const list = await (await ani.send('GET', `/projects/${id}/shares`)).json();
  assert.deepEqual(
    (list as Share[]).map((item) => Object.keys(item).sort()),
    [['createdAt', 'expiresAt', 'id']],
  );
  for (let i = 0; i < 2; i++)
    assert.equal((await ani.send('POST', `/projects/${id}/shares/${link}/delete`)).status, 200);
  assert.deepEqual(await answer(open(visitor, code)), gone);
});

test('a link ends with its date, the cloud copy or the account', async (t) => {
  const { browser, rows } = await startAccounts(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const [ani, visitor] = [browser(), browser()];
  await ani.signIn('ani');
  const id = await ani.createProject('song');
  const [week, month] = [await share(ani, id, undefined, 7), await share(ani, id)];
  await ani.send('POST', '/sign-out');
  t.mock.timers.tick(7 * DAY - 1);
  assert.equal((await open(visitor, week.code)).status, 200);
  t.mock.timers.tick(1);
  assert.deepEqual(await answer(open(visitor, week.code)), gone);
  assert.equal((await open(visitor, month.code)).status, 200);

  await ani.signIn('ani');
  assert.equal((await ani.send('POST', `/projects/${id}/delete`)).status, 200);
  assert.deepEqual(await answer(open(visitor, month.code)), gone);

  const { code } = await share(ani, await ani.createProject('second'));
  assert.equal((await ani.send('POST', '/delete-user')).status, 200);
  assert.deepEqual(await answer(open(visitor, code)), gone);
  assert.deepEqual(rows('share'), []);
});

test('a shared version and its audio stay until the link ends', async (t) => {
  const { browser, rows } = await startAccounts(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const [ani, visitor] = [browser(), browser()];
  await ani.signIn('ani');
  const id = await ani.createProject('song');
  const hash = await saveClip(ani, id, 1);
  let { head: parent } = await read(ani, id);
  async function save(changes: object) {
    t.mock.timers.tick(1000);
    const next = version({ parent, ...changes });
    assert.equal((await ani.save(id, next)).status, 200);
    parent = next.id;
  }
  await save(spoken(hash, { parent }));
  const shared = parent;
  const { code } = await share(ani, id, undefined, 90);
  // Overriding this version in a conflict keeps it for 30 days, which is shorter.
  await save({ resolved: true });
  for (let i = 0; i < 50; i++) await save({});
  const versions = async () => (await read(ani, id)).revisions.map((item) => item.id);
  assert.ok((await versions()).includes(shared));

  t.mock.timers.tick(60 * DAY);
  await ani.signIn('ani');
  await save({});
  assert.equal((await open(visitor, code, `/clips/${hash}`)).status, 200);

  t.mock.timers.tick(30 * DAY);
  await ani.signIn('ani');
  await save({});
  assert.ok(!(await versions()).includes(shared));
  assert.deepEqual([rows('clip').length, rows('share').length], [0, 0]);
});

test('links have a fixed choice of dates and a limit per song', async (t) => {
  const ani = (await startAccounts(t)).browser();
  await ani.signIn('ani');
  const id = await ani.createProject('song');
  const { head: revision } = await read(ani, id);
  const create = (body: object) => answer(ani.send('POST', `/projects/${id}/shares`, body));
  for (const days of [0, 31, '30', undefined, null])
    assert.equal((await create({ revision, days })).code, 'INVALID_SHARE');
  assert.equal((await create({ days: 30 })).code, 'INVALID_SHARE');
  assert.equal((await create({ revision: 'missing', days: 30 })).code, 'REVISION_NOT_FOUND');

  const links = [];
  for (let i = 0; i < 20; i++) links.push(await share(ani, id));
  assert.equal(new Set(links.map(({ code }) => code)).size, 20);
  assert.equal((await create({ revision, days: 30 })).code, 'TOO_MANY_LINKS');
  await ani.send('POST', `/projects/${id}/shares/${links[0].id}/delete`);
  await share(ani, id);
});
