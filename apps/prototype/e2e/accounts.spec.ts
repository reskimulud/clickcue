import type { Page } from '@playwright/test';
import { button, demo, enterLive, expect, openDemo, test } from '../../web/e2e/fixtures';

type Session = { user: { email: string } } | null;

// Stand in for the account chooser. The rest of the redirect is real.
async function signIn(page: Page, identity: string) {
  await page.route('https://accounts.google.com/**', (route) => {
    const query = new URL(route.request().url()).searchParams;
    const callback = `${query.get('redirect_uri')}?code=${identity}&state=${query.get('state')}`;
    return route.fulfill({ status: 302, headers: { location: callback } });
  });
  await page.evaluate(async () => {
    const response = await fetch('/account/sign-in/social', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', callbackURL: '/studio' }),
    });
    const { url } = (await response.json()) as { url: string };
    window.location.assign(url);
  });
  await expect.poll(() => email(page)).toBe(`${identity}@example.test`);
  await expect(page).toHaveURL('/studio');
  await page.unroute('https://accounts.google.com/**');
}

async function get<T>(page: Page, path: string): Promise<T> {
  return page.evaluate(async (url) => (await fetch(url)).json() as Promise<T>, `/account${path}`);
}

async function email(page: Page) {
  // The page can navigate while this runs.
  const session = await get<Session>(page, '/get-session').catch(() => null);
  return session?.user.email;
}

async function signOut(page: Page) {
  await page.evaluate(() =>
    fetch('/account/sign-out', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }),
  );
  expect(await email(page)).toBeUndefined();
}

/** Everything Studio keeps on this device. Autosave alone refreshes `updatedAt`. */
async function localData(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('clickcue');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const stores = await Promise.all(
      [...db.objectStoreNames].map(async (name) => {
        const store = db.transaction(name).objectStore(name);
        const read = <T>(request: IDBRequest<T>) =>
          new Promise<T>((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
        const [keys, values] = await Promise.all([read(store.getAllKeys()), read(store.getAll())]);
        return { name, keys, values };
      }),
    );
    db.close();
    return JSON.stringify([stores, { ...localStorage }], (key, value: unknown) =>
      key === 'updatedAt' ? undefined : value,
    );
  });
}

// Signing in leaves the page. Studio saves 400 ms after the last change, so a
// redirect before that would lose it.
async function openSavedDemo(page: Page) {
  await openDemo(page);
  await expect.poll(() => localData(page)).toContain(demo.project.id);
}

test('signing in, switching accounts and signing out leave the local project alone', async ({
  page,
}) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET') uploads.push(request.postData() ?? '');
  });
  await openSavedDemo(page);
  await page.getByLabel('Song title').fill('Only on this device');
  await expect.poll(() => localData(page)).toContain('Only on this device');
  const before = await localData(page);

  for (const identity of ['ani', 'budi']) {
    await signIn(page, identity);
    await expect(page.getByLabel('Song title')).toHaveValue('Only on this device');
    await expect(page.locator('.cue-block')).toHaveCount(2);
    expect(await localData(page)).toBe(before);
    expect(await get(page, '/projects')).toEqual([]);
    await signOut(page);
    expect(await localData(page)).toBe(before);
  }
  expect(uploads).toHaveLength(4);
  expect(uploads.join()).not.toMatch(/Only on this device|sections|cues/);
});

test('a signed-in browser still rehearses offline and stores no identity', async ({
  page,
  context,
}) => {
  await openSavedDemo(page);
  await signIn(page, 'ani');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await enterLive(page);
  await button(page, 'Prepare offline').click();
  await expect(page.locator('[data-check=assets] dd')).toHaveText('Ready');

  const cached = await page.evaluate(async () => {
    const entries: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys())
        entries.push(request.url, await (await cache.match(request))!.text());
    }
    return entries;
  });
  expect(cached.length).toBeGreaterThan(0);
  expect(cached.filter((entry) => /\/account\/|ani@example\.test/.test(entry))).toEqual([]);

  await context.setOffline(true);
  const response = await page.reload();
  expect(response?.fromServiceWorker()).toBe(true);
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await page.locator('.cue-block').first().click();
  await button(page, 'Play cue').click();
  await expect(button(page, 'Playing…')).toBeVisible();
  await expect(button(page, 'Play cue')).toBeEnabled();
  await expect(page.locator('.notice.err')).toHaveCount(0);

  await context.setOffline(false);
  expect(await email(page)).toBe('ani@example.test');
});

test('Studio opens, edits and saves while accounts are unavailable', async ({ page }) => {
  await openSavedDemo(page);
  await signIn(page, 'ani');
  await page.route('**/account/**', (route) => route.fulfill({ status: 503 }));
  await page.reload();
  await page.getByLabel('Song title').fill('Saved without accounts');
  await expect.poll(() => localData(page)).toContain('Saved without accounts');
  const download = page.waitForEvent('download');
  await button(page, 'Save .mcue').click();
  expect((await download).suggestedFilename()).toBe('saved-without-accounts.mcue');
  await expect(page.locator('.notice.err')).toHaveCount(0);

  await page.unroute('**/account/**');
  expect(await email(page)).toBe('ani@example.test');
});
