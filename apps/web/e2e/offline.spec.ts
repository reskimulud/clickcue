import { test, expect, openDemo, button } from './fixtures';

test.use({ serviceWorkers: 'allow' });

test('restore the autosaved project, then reopen Studio offline and play a rendered cue', async ({
  page,
  context,
}) => {
  await openDemo(page);
  const title = page.getByLabel('Song title');
  await title.fill('Offline rehearsal');
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const databases = await indexedDB.databases();
        if (!databases.some((db) => db.name === 'clickcue')) return;
        return new Promise<string>((resolve, reject) => {
          const request = indexedDB.open('clickcue');
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            const current = db.transaction('kv').objectStore('kv').get('current');
            current.onsuccess = () => resolve(current.result?.song.title);
            current.onerror = () => reject(current.error);
            db.close();
          };
        });
      }),
    )
    .toBe('Offline rehearsal');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  // The first controlled load populates the runtime cache of hashed chunks.
  await page.reload();
  await expect(title).toHaveValue('Offline rehearsal');
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const assets = performance
          .getEntriesByType('resource')
          .map((e) => e.name)
          .filter((url) => url.includes('/_next/static/') && /\.(js|css)$/.test(url));
        return (
          assets.length > 0 &&
          (await Promise.all(assets.map((url) => caches.match(url)))).every(Boolean)
        );
      }),
    )
    .toBe(true);
  await context.setOffline(true);
  const response = await page.reload();
  expect(response?.fromServiceWorker()).toBe(true);
  await expect(title).toHaveValue('Offline rehearsal');
  await page.locator('.cue-block').first().click();
  await button(page, 'Play cue').click();
  await expect(button(page, 'Playing…')).toBeVisible();
  await expect(button(page, 'Play cue')).toBeEnabled();
  await expect(page.locator('.notice.err')).toHaveCount(0);
});
