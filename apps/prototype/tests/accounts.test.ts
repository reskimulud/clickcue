import assert from 'node:assert/strict';
import test from 'node:test';
import { inspect } from 'node:util';
import { startAccounts } from './browser';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

test('Google sign-in returns to Studio with a first-party HttpOnly cookie', async (t) => {
  const browser = (await startAccounts(t)).browser();
  assert.equal(await browser.email(), undefined);

  const callback = await browser.signIn('ani');
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get('location'), '/studio');
  const cookie = callback.headers.getSetCookie().find((item) => item.includes('session_token'));
  assert.match(cookie!, /^__Secure-/);
  assert.match(cookie!, /; HttpOnly/);
  assert.match(cookie!, /; Secure/);
  assert.match(cookie!, /; SameSite=Lax/);
  assert.doesNotMatch(cookie!, /; Domain=/);
  assert.equal(await browser.email(), 'ani@example.test');
});

test('only the address and subject are stored', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const ani = browser();
  await ani.signIn('ani');
  // Signing in again takes the update path of the same records.
  await ani.signIn('ani');

  const stored = JSON.stringify(['user', 'account', 'session', 'verification'].map(rows));
  assert.match(stored, /ani@example\.test/);
  assert.match(stored, /google-ani/);
  assert.doesNotMatch(stored, /private|203\.0\.113\.7/i);
});

test('opening an account creates no project', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const ani = browser();
  await ani.signIn('ani');
  assert.deepEqual(await ani.projects(), []);
  assert.deepEqual(rows('project'), []);
});

test('a token read from the database is not enough to sign in', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const [ani, thief] = [browser(), browser()];
  await ani.signIn('ani');
  const [name] = [...ani.cookies.keys()];
  const token = String(rows('session')[0].token);
  for (const value of [token, `${token}.${'A'.repeat(43)}=`]) {
    thief.cookies.set(name, encodeURIComponent(value));
    assert.equal(await thief.email(), undefined);
  }
});

test('sign-out revokes the session on the server', async (t) => {
  const browser = (await startAccounts(t)).browser();
  await browser.signIn('ani');
  const copied = new Map(browser.cookies);
  await browser.send('POST', '/sign-out');
  assert.equal(await browser.email(), undefined);

  browser.cookies = copied;
  assert.equal(await browser.email(), undefined);
  assert.equal((await browser.send('GET', '/projects')).status, 401);
});

test('a session on a lost device can be revoked from another one', async (t) => {
  const { browser } = await startAccounts(t);
  const [laptop, tablet, other] = [browser(), browser(), browser()];
  await laptop.signIn('ani');
  await tablet.signIn('ani');
  await other.signIn('budi');

  assert.equal((await laptop.send('POST', '/revoke-other-sessions')).status, 200);
  assert.equal(await tablet.email(), undefined);
  assert.equal(await laptop.email(), 'ani@example.test');
  assert.equal(await other.email(), 'budi@example.test');
});

test('a session ends after 30 days even when it is in use', async (t) => {
  const browser = (await startAccounts(t)).browser();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await browser.signIn('ani');
  t.mock.timers.tick(29 * DAY);
  assert.equal(await browser.email(), 'ani@example.test');
  t.mock.timers.tick(DAY + MINUTE);
  assert.equal(await browser.email(), undefined);
  assert.equal((await browser.send('GET', '/projects')).status, 401);
});

test('switching accounts in one browser separates their projects', async (t) => {
  const browser = (await startAccounts(t)).browser();
  await browser.signIn('ani');
  const project = await browser.createProject('song');
  const previous = new Map(browser.cookies);
  await browser.send('POST', '/sign-out');
  await browser.signIn('budi');
  assert.notDeepEqual(browser.cookies, previous);
  assert.equal(await browser.email(), 'budi@example.test');
  assert.deepEqual(await browser.projects(), []);
  assert.equal((await browser.send('GET', `/projects/${project}`)).status, 404);
});

test('other sites cannot act for a signed-in user or receive the redirect', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  const browser = (await startAccounts(t)).browser();
  await browser.signIn('ani');
  const evil = 'https://evil.test';
  for (const path of ['/sign-out', '/delete-user'])
    assert.equal((await browser.send('POST', path, {}, evil)).status, 403, path);
  const redirect = { provider: 'google', callbackURL: `${evil}/studio` };
  assert.equal((await browser.send('POST', '/sign-in/social', redirect)).status, 403);
  assert.equal(await browser.email(), 'ani@example.test');
});

test('deleting an account needs a recent sign-in and leaves other accounts alone', async (t) => {
  const { browser, rows } = await startAccounts(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const [laptop, tablet, other] = [browser(), browser(), browser()];
  await other.signIn('budi');
  await other.createProject('kept');
  await tablet.signIn('ani');
  await laptop.signIn('ani');
  await laptop.createProject('removed');

  t.mock.timers.tick(11 * MINUTE);
  assert.equal((await laptop.send('POST', '/delete-user')).status, 400);
  assert.equal(rows('user').length, 2);

  await laptop.signIn('ani');
  assert.equal((await laptop.send('POST', '/delete-user')).status, 200);
  assert.equal(await laptop.email(), undefined);
  assert.equal(await tablet.email(), undefined);
  const left = JSON.stringify(['user', 'account', 'session', 'project', 'revision'].map(rows));
  assert.doesNotMatch(left, /ani|removed/);
  assert.deepEqual(await other.projects(), ['kept']);

  // The same Google account starts from nothing.
  await laptop.signIn('ani');
  assert.deepEqual(await laptop.projects(), []);
});

test('an unavailable database is an error, not a sign-out', async (t) => {
  const log = t.mock.method(console, 'error', () => undefined);
  const { browser, database } = await startAccounts(t);
  const ani = browser();
  await ani.signIn('ani');
  const cookies = new Map(ani.cookies);
  database.close();
  const response = await ani.send('GET', '/get-session');
  assert.ok(response.status >= 500, `Expected a server error, received ${response.status}`);
  assert.deepEqual(ani.cookies, cookies);

  const token = [...cookies.values()].map((value) => decodeURIComponent(value).split('.')[0]);
  const logged = inspect(log.mock.calls.map((call) => call.arguments));
  assert.ok(log.mock.callCount() > 0);
  for (const secret of ['ani@example.test', ...token]) assert.ok(!logged.includes(secret));
});
