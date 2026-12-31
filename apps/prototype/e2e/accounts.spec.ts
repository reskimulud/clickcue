import { button, enterLive, expect, fileAction, test } from '../../web/e2e/fixtures';
import { cloudSongs, email, localData, openSavedDemo, signIn, signOut } from './helpers';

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
    expect(await cloudSongs(page)).toEqual([]);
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
  await fileAction(page, 'Save .mcue');
  expect((await download).suggestedFilename()).toBe('saved-without-accounts.mcue');
  await expect(page.locator('.notice.err')).toHaveCount(0);

  await page.unroute('**/account/**');
  expect(await email(page)).toBe('ani@example.test');
});
