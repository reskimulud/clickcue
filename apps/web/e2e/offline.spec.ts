import { test, expect, enterLive, openDemo, button } from './fixtures';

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

test('prepare the first visit, recover missing assets and play a cue in Live Mode offline', async ({
  page,
  context,
}) => {
  const requests: string[] = [];
  context.on('request', (request) => {
    if (new URL(request.url()).pathname === '/tts') requests.push(request.method());
  });
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    Object.assign(window, { samples: 0 });
    AudioBufferSourceNode.prototype.start = function (...args) {
      Object.assign(window, { samples: this.buffer?.length ?? 0 });
      start.apply(this, args);
    };
  });
  await openDemo(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await enterLive(page);
  const shell = page.locator('[data-check=assets] dd');
  await button(page, 'Prepare offline').click();
  await expect(shell).toHaveText('Ready');
  await context.setOffline(true);
  const reload = await page.reload();
  expect(reload?.fromServiceWorker()).toBe(true);
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await enterLive(page);
  await expect(shell).toHaveText('Ready');
  await button(page, 'Check audio').click();
  await expect(page.locator('[data-check=decode] dd')).toHaveText('Ready');
  await button(page, 'Start').click();
  await expect
    .poll(() => page.evaluate<number>('window.samples'), { timeout: 12000 })
    .toBeGreaterThan(0);
  await button(page, 'Stop').click();
  await page.evaluate(async () => {
    const cache = await caches.open('clickcue-shell-v1');
    const url = document.querySelector<HTMLLinkElement>('link[rel=stylesheet]')!.href;
    if (!(await cache.delete(url))) throw new Error('Missing fixture stylesheet');
  });
  await button(page, 'Check again').click();
  await expect(shell).toHaveText('Incomplete');
  await expect(button(page, 'Prepare offline')).toBeDisabled();
  const failed = await page.reload();
  expect(failed?.status()).toBe(503);
  await expect(page.getByText(/Studio is missing offline files/)).toBeVisible();
  await expect(page.getByText(/File offline Studio belum lengkap/)).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('link', { name: /Retry/ }).click();
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await enterLive(page);
  await button(page, 'Prepare offline').click();
  await expect(shell).toHaveText('Ready');
  expect(requests).toEqual([]);
});

test('in-memory clips do not guarantee recovery from IndexedDB', async ({ page, context }) => {
  await openDemo(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await enterLive(page);
  const status = page.locator('[data-check=assets] dd');
  await button(page, 'Prepare offline').click();
  await expect(status).toHaveText('Ready');
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('clickcue');
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('tts', 'readwrite');
          tx.objectStore('tts').clear();
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      }),
  );
  await button(page, 'Check audio').click();
  await expect(status).toHaveText('Incomplete');
  await expect(page.locator('[data-check=decode] dd')).toHaveText('Ready');
  await expect(page.getByText(/Save a .mcue backup/)).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await enterLive(page);
  await expect(page.locator('[data-check=voices] dd')).toHaveText('Incomplete');
  await expect(button(page, 'Rehearse with click only')).toBeEnabled();
});

for (const path of [
  '/shared#unavailable',
  '/assistant/connect?sig=fixture',
  '/mcp',
  '/.well-known/oauth-protected-resource/mcp',
  '/.well-known/oauth-authorization-server/account',
])
  test('offline navigation never falls back to Studio for ' + path, async ({ page, context }) => {
    await openDemo(page);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    try {
      const response = await page.goto(path).catch(() => null);
      expect(response?.ok()).toBeFalsy();
      await expect(page.getByLabel('Song title')).toHaveCount(0);
    } finally {
      await context.setOffline(false);
    }
  });
