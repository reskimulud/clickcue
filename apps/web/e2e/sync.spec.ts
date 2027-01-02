import { createHash, randomUUID } from 'node:crypto';
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import {
  fileAction,
  test,
  expect,
  button,
  openDemo,
  enterLive,
  demo,
  openAccount,
  setLocale,
} from './fixtures';

async function cloud(page: Page) {
  const api = {
    owner: 'ani',
    head: '',
    down: false,
    deleted: false,
    clips: new Set<string>(),
    projects: [] as string[],
    saves: [] as { owner: string; title: string }[],
  };
  await page.route('**/account/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice('/account/'.length);
    if (path === 'get-session') {
      const user = { id: api.owner, email: api.owner + '@example.test' };
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(api.owner ? { user } : null),
      });
    }
    const owner = request.headers()['x-clickcue-account'];
    if (owner !== api.owner)
      return route.fulfill({ status: 409, json: { code: 'ACCOUNT_CHANGED' } });
    if (path === 'delete-user') {
      api.owner = '';
      return route.fulfill({ json: { success: true } });
    }
    if (path === 'projects' && request.method() === 'GET') return route.fulfill({ json: [] });
    api.projects.push(owner);
    if (api.down) return route.fulfill({ status: 503 });
    if (path === 'projects') return route.fulfill({ json: { id: 'p' } });
    if (path === 'projects/p') return route.fulfill({ json: { head: api.head, schema: 1 } });
    if (path === 'projects/p/delete') {
      api.deleted = true;
      return route.fulfill({ json: { success: true } });
    }
    const body = request.postDataJSON();
    if (path === 'projects/p/clips') {
      const hash = createHash('sha256').update(Buffer.from(body.base64, 'base64')).digest('hex');
      api.clips.add(hash);
      return route.fulfill({ json: { hash } });
    }
    if (path === 'projects/p/revisions') {
      const missing = Object.values<string>(body.clips).filter((hash) => !api.clips.has(hash));
      if (missing.length)
        return route.fulfill({ status: 422, json: { code: 'MISSING_CLIPS', missing } });
      api.head = body.id;
      api.saves.push({ owner, title: body.song.title });
      return route.fulfill({ json: { head: api.head } });
    }
    return route.abort();
  });
  return api;
}

async function queue(page: Page) {
  return page.evaluate(async () => {
    const read = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await read(indexedDB.open('clickcue-sync'));
    const records = await read(db.transaction('songs').objectStore('songs').getAll());
    db.close();
    const local = await read(indexedDB.open('clickcue', 1));
    const saved = await read(local.transaction('kv').objectStore('kv').get('current'));
    local.close();
    return {
      saved: saved?.song.title,
      songs: records.filter((r) => r.local).map((r) => [r.account, r.local.song.title]),
    };
  });
}

async function enable(page: Page) {
  await openDemo(page);
  await openAccount(page);
  await button(page, 'Set up sync').click();
  await button(page, 'Sync this song').click();
  await expect(page.locator('.song-sync').getByText('Synced', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
}

const wake = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

if (process.env.ACCOUNT_API_ORIGIN && process.env.STUDIO_SYNC === 'true') {
  for (const id of [false, true]) {
    test(
      '@mobile @a11y sync requires per-song consent in ' + (id ? 'id' : 'en'),
      async ({ page }, info) => {
        const api = await cloud(page);
        await openDemo(page);
        await setLocale(page, id ? 'id' : 'en');
        await openAccount(page, id ? 'Pustaka' : 'Library', id);
        await button(page, id ? 'Atur sinkronisasi' : 'Set up sync').click();
        const panel = page.locator('.song-sync');
        await expect(panel).toContainText(
          id ? 'Nama, ukuran, dan sidik jari' : 'names, sizes and fingerprints',
        );
        const dialog = page.getByRole('dialog', { name: id ? 'Atur sinkronisasi' : 'Set up sync' });
        await expect(button(page, id ? 'Batal' : 'Cancel')).toBeFocused();
        expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
        await info.attach('song-sync', {
          body: await dialog.screenshot(),
          contentType: 'image/png',
        });
        const scan = await new AxeBuilder({ page })
          .include('.account-page')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(scan.violations.map((v) => v.id)).toEqual([]);
        await wake(page);
        expect(api.projects).toEqual([]);
        const confirm = button(page, id ? 'Sinkronkan lagu ini' : 'Sync this song');
        if (info.project.use.hasTouch) await confirm.tap();
        else await confirm.press('Enter');
        await expect(panel).toContainText(id ? 'Tersinkron' : 'Synced');
        expect(api.clips.size).toBe(2);
        api.head = randomUUID();
        const manage = button(page, id ? 'Kelola sinkronisasi' : 'Manage sync');
        await expect(manage.locator('svg')).toBeVisible();
        await manage.click();
        await button(page, id ? 'Coba sinkronkan lagi' : 'Retry sync').click();
        await expect(panel).toContainText(id ? 'versi baru' : 'newer cloud version');
        await expect(panel).toContainText(demo.project.song.title);
        await manage.click();
        const stop = button(page, id ? 'Hentikan sinkronisasi' : 'Stop sync');
        await stop.click();
        await page.keyboard.press('Escape');
        await expect(stop).toBeFocused();
        await stop.click();
        await button(page, id ? 'Hentikan di sini' : 'Stop syncing here').click();
        await expect(panel).toContainText(id ? 'nonaktif' : 'Sync is off');
        expect(api.deleted).toBe(false);
        expect((await queue(page)).songs).toEqual([]);
      },
    );
  }

  test('a closed song waits across restart for the original owner, then deletion clears only sync data', async ({
    page,
  }) => {
    const api = await cloud(page);
    await enable(page);
    api.down = true;
    const title = page.getByLabel('Song title');
    await title.fill('Waiting edit');
    page.once('dialog', (dialog) => dialog.accept());
    await fileAction(page, 'New');
    await expect
      .poll(() => queue(page))
      .toEqual({ saved: 'New Song', songs: [['ani', 'Waiting edit']] });
    api.owner = 'budi';
    api.down = false;
    await page.reload();
    await expect(button(page, 'Account')).toHaveAttribute('data-active', 'true');
    await title.fill('Private local edit');
    await wake(page);
    await expect.poll(async () => (await queue(page)).saved).toBe('Private local edit');
    expect(api.projects).not.toContain('budi');
    expect(api.saves).toHaveLength(1);
    api.owner = 'ani';
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => api.saves.at(-1)).toEqual({ owner: 'ani', title: 'Waiting edit' });
    await openAccount(page, 'Settings');
    await button(page, 'Delete account').click();
    await button(page, 'Permanently delete account').click();
    await expect(page.getByText(/Account deleted/)).toBeVisible();
    expect(await queue(page)).toEqual({ saved: 'Private local edit', songs: [] });
  });

  test('playing in the editor keeps sync management but does not load cloud songs', async ({
    page,
  }) => {
    await cloud(page);
    await enable(page);
    let reads = 0;
    await page.route('**/account/projects', (route) => {
      reads++;
      return route.fallback();
    });
    await button(page, 'Play').click();
    await expect(button(page, 'Stop')).toBeVisible();
    await openAccount(page);
    await expect(button(page, 'Manage sync')).toBeVisible();
    await expect(button(page, 'Version history')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Cloud songs' })).toHaveCount(0);
    const clock = page.locator('.transport-time');
    await expect(clock).not.toHaveText((await clock.textContent())!);
    await button(page, 'Back to Studio').click();
    await button(page, 'Stop').click();
    expect(reads).toBe(0);
  });

  test('an outage leaves playback running, retry and cloud deletion preserve local data', async ({
    page,
  }) => {
    const api = await cloud(page);
    await enable(page);
    api.down = true;
    await page.getByLabel('Song title').fill('Rehearsal');
    await wake(page);
    await enterLive(page);
    await button(page, 'Start').click();
    await expect(page.locator('.song-status')).toContainText('Waiting to sync');
    await openAccount(page);
    await expect(page.locator('.song-sync').getByText(/Waiting to sync/)).toBeVisible();
    const clock = page.locator('.live-position');
    await expect(clock).not.toHaveText((await clock.textContent())!);
    api.down = false;
    await button(page, 'Manage sync').click();
    await button(page, 'Retry sync').click();
    await expect(page.locator('.song-sync').getByText('Synced', { exact: true })).toBeVisible();
    expect(api.saves.at(-1)?.title).toBe('Rehearsal');
    await button(page, 'Manage sync').click();
    await button(page, 'Delete cloud copy').click();
    await button(page, 'Cancel').click();
    await expect(button(page, 'Delete cloud copy')).toBeFocused();
    await button(page, 'Delete cloud copy').click();
    expect(api.deleted).toBe(false);
    await button(page, 'Delete permanently').click();
    await expect(button(page, 'Set up sync')).toBeVisible();
    expect(api.deleted).toBe(true);
    expect(await queue(page)).toEqual({ saved: 'Rehearsal', songs: [] });
    await page.keyboard.press('Escape');
    await button(page, 'Stop').click();
  });

  test('session expiry holds edits until the same account returns', async ({ page }) => {
    const api = await cloud(page);
    await enable(page);
    api.owner = '';
    await button(page, 'Account').click();
    await expect(page.getByText(/Your session ended/)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByLabel('Song title').fill('Expired edit');
    await expect
      .poll(() => queue(page))
      .toEqual({ saved: 'Expired edit', songs: [['ani', 'Expired edit']] });
    await wake(page);
    expect(api.saves).toHaveLength(1);
    api.owner = 'ani';
    await button(page, 'Account').click();
    await expect(page.locator('.song-sync').getByText('Synced', { exact: true })).toBeVisible();
    expect(api.saves.at(-1)).toEqual({ owner: 'ani', title: 'Expired edit' });
  });

  test.describe('offline', () => {
    test.use({ serviceWorkers: 'allow' });
    test('the old local database and cue cache survive offline startup and new edits', async ({
      page,
      context,
    }) => {
      await cloud(page);
      await enable(page);
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
      await enterLive(page);
      await button(page, 'Prepare offline').click();
      await expect(page.locator('[data-check=assets] dd')).toHaveText('Ready');
      await page.unroute('**/account/**');
      await context.setOffline(true);
      expect((await page.reload())?.fromServiceWorker()).toBe(true);
      await expect(page.locator('.cue-block')).toHaveCount(2);
      await page.getByLabel('Song title').fill('Offline');
      await expect
        .poll(() => queue(page))
        .toEqual({ saved: 'Offline', songs: [['ani', 'Offline']] });
      await page.locator('.cue-block').first().click();
      await button(page, 'Play cue').click();
      await expect(button(page, 'Playing…')).toBeVisible();
    });
  });
}
