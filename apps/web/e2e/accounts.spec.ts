import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import {
  test,
  expect,
  button,
  studio,
  openDemo,
  enterLive,
  demo,
  openAccount,
  accounts,
  setLocale,
} from './fixtures';

async function consent(page: Page) {
  const submit = button(page, 'Continue with Google');
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveCSS('opacity', '1');
  await expect(submit).toHaveCSS('color', 'rgb(148, 163, 184)');
  await page.getByRole('dialog').getByRole('checkbox').check();
  await submit.click();
}

async function localData(page: Page) {
  return page.evaluate(async () => {
    const read = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await read(indexedDB.open('clickcue'));
    const tx = db.transaction(['kv', 'tts', 'handles']);
    const [project, audio, handle] = await Promise.all([
      read(tx.objectStore('kv').get('current')),
      read(tx.objectStore('tts').getAll()),
      read(tx.objectStore('handles').get('test-handle')),
    ]);
    db.close();
    return {
      id: project?.id,
      title: project?.song.title,
      clips: audio.map((item) => item.base64.length),
      handle: handle?.name,
    };
  });
}

async function accessible(page: Page) {
  const scan = await new AxeBuilder({ page })
    .include('.account-page')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(scan.violations.map((v) => v.id)).toEqual([]);
}

if (!process.env.ACCOUNT_API_ORIGIN) {
  test('default Studio sends no account requests', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/account/')) requests.push(req.url());
    });
    await studio(page);
    await enterLive(page);
    await expect(button(page, 'Account')).toHaveCount(0);
    await expect(button(page, 'Sign in')).toHaveCount(0);
    expect(requests).toEqual([]);
  });
} else {
  test('flush immediately, switch, revoke and delete without changing device data', async ({
    page,
  }) => {
    const api = await accounts(page);
    await openDemo(page);
    await page.evaluate(async () => {
      const dir = await navigator.storage.getDirectory();
      const handle = await dir.getFileHandle('reference.wav', { create: true });
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('clickcue');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('handles', 'readwrite');
          tx.objectStore('handles').put(handle, 'test-handle');
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      });
      // Make an ordinary debounce unable to win this test even on a slow runner.
      const timeout = window.setTimeout.bind(window);
      window.setTimeout = ((fn: TimerHandler, delay?: number, ...args: unknown[]) =>
        timeout(fn, delay === 400 ? 60000 : delay, ...args)) as typeof window.setTimeout;
    });
    await page.getByLabel('Song title').fill('Last edit before login');
    await button(page, 'Sign in').click();
    await consent(page);
    await expect(page.getByLabel('Song title')).toHaveValue('Last edit before login');
    await expect(button(page, 'Account')).toHaveAttribute('data-active', 'true');
    const saved = await localData(page);
    expect(saved).toMatchObject({
      id: demo.project.id,
      title: 'Last edit before login',
      handle: 'reference.wav',
    });
    expect(saved.clips).toHaveLength(2);
    expect(api.posts).toEqual(['sign-in/social']);
    expect(api.payloads).toEqual([{ provider: 'google', callbackURL: '/studio' }]);
    await openAccount(page, 'Settings');
    await expect(
      page.getByRole('group', { name: 'Account' }).getByText('ani@example.test'),
    ).toBeVisible();
    await expect(page.locator('.account-settings > section')).toHaveCount(4);
    await expect(page.locator('.account-settings .account-danger')).toHaveCount(1);
    await expect(page.locator('.account-nav-avatar')).toHaveText('A');
    await expect(button(page, 'Sign out').locator('svg')).toBeVisible();
    expect(
      await page.locator('.account-settings details.account-notice ul li').count(),
    ).toBeGreaterThanOrEqual(3);
    await button(page, 'Sign out other devices').click();
    await expect(page.getByText('Other devices have been signed out.')).toBeVisible();
    api.next = 'budi';
    await button(page, 'Switch account').click();
    await consent(page);
    await expect(page.getByRole('dialog')).toBeHidden();
    await openAccount(page, 'Settings');
    await expect(
      page.getByRole('group', { name: 'Account' }).getByText('budi@example.test'),
    ).toBeVisible();
    expect(await localData(page)).toEqual(saved);
    await button(page, 'Delete account').click();
    await button(page, 'Cancel').click();
    expect(api.posts).not.toContain('delete-user');
    await button(page, 'Delete account').click();
    await button(page, 'Permanently delete account').click();
    await expect(page.getByText(/Account deleted/)).toBeVisible();
    expect(api.owners).toEqual(['ani', 'ani', 'budi']);
    expect(api.posts).toEqual([
      'sign-in/social',
      'revoke-other-sessions',
      'sign-out',
      'sign-in/social',
      'delete-user',
    ]);
    expect(await localData(page)).toEqual(saved);
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.locator('.cue-block')).toHaveCount(2);
    expect(await localData(page)).toEqual(saved);
  });

  test('failed persistence keeps Studio open and offers a portable backup', async ({ page }) => {
    const api = await accounts(page);
    await openDemo(page);
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        if (this.name === 'kv') throw new DOMException('Full', 'QuotaExceededError');
        return put.call(this, value, key);
      };
    });
    await page.getByLabel('Song title').fill('Recovery');
    await button(page, 'Sign in').click();
    await consent(page);
    await expect(page.getByText(/couldn’t save/)).toBeVisible();
    expect(api.posts).toEqual([]);
    const download = page.waitForEvent('download');
    await button(page, 'Download .mcue backup').click();
    expect((await download).suggestedFilename()).toBe('recovery.mcue');
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Song title')).toHaveValue('Recovery');
  });

  test('expiry, a stale tab and fresh sign-in are distinct from explicit sign-out', async ({
    page,
  }) => {
    const api = await accounts(page);
    api.user = 'ani';
    await studio(page);
    await openAccount(page, 'Settings');
    await expect(
      page.getByRole('group', { name: 'Account' }).getByText('ani@example.test'),
    ).toBeVisible();
    api.recent = false;
    await button(page, 'Delete account').click();
    await button(page, 'Permanently delete account').click();
    await expect(page.getByText(/within 10 minutes/)).toBeVisible();
    await button(page, 'Sign in again').click();
    await expect(button(page, 'Continue with Google')).toBeDisabled();
    await button(page, 'Cancel').click();
    api.user = 'budi';
    await button(page, 'Sign out').click();
    await expect(page.getByText(/active account changed/)).toBeVisible();
    await expect(
      page.getByRole('group', { name: 'Account' }).getByText('budi@example.test'),
    ).toBeVisible();
    api.user = '';
    await page.reload();
    await button(page, 'Account').click();
    await expect(page.getByText(/Your session ended/)).toBeVisible();
    api.user = 'ani';
    await page.reload();
    await button(page, 'Account').click();
    await button(page, 'Sign out').click();
    await expect(page.getByText('You’re signed out')).toBeVisible();
    await page.reload();
    await button(page, 'Sign in').click();
    await expect(page.getByText('You’re signed out')).toBeVisible();
  });

  test('an outage does not stop Live Mode and retry restores the existing session', async ({
    page,
  }) => {
    const api = await accounts(page);
    api.user = 'ani';
    await openDemo(page);
    await enterLive(page);
    await button(page, 'Start').click();
    await expect(page.getByText('Now playing')).toBeVisible();
    api.offline = true;
    await button(page, 'Account').click();
    await expect(page.getByText(/can’t reach/)).toBeVisible();
    const clock = page.locator('.live-position');
    const before = await clock.textContent();
    await expect(clock).not.toHaveText(before!);
    api.offline = false;
    await button(page, 'Try again').click();
    await button(page, 'Settings').click();
    await expect(
      page.getByRole('group', { name: 'Account' }).getByText('ani@example.test'),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button(page, 'Stop')).toBeEnabled();
    await button(page, 'Stop').click();
  });

  test.describe('offline account startup', () => {
    test.use({ serviceWorkers: 'allow' });
    test('a static shell restores cached cues without an account or cached identity', async ({
      page,
      context,
    }) => {
      const api = await accounts(page);
      api.user = 'ani';
      await openDemo(page);
      await expect(button(page, 'Account')).toHaveAttribute('data-active', 'true');
      await expect.poll(async () => (await localData(page)).id).toBe(demo.project.id);
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
      await enterLive(page);
      await button(page, 'Prepare offline').click();
      await expect(page.locator('[data-check=assets] dd')).toHaveText('Ready');
      const stored = await page.evaluate(async () => {
        const urls: string[] = [];
        for (const name of await caches.keys()) {
          const cache = await caches.open(name);
          for (const request of await cache.keys()) urls.push(request.url);
        }
        return JSON.stringify([
          urls,
          { ...localStorage },
          { ...sessionStorage },
          await (await caches.match('/studio'))?.text(),
        ]);
      });
      expect(stored).not.toMatch(/ani@example|\/account\//);
      await page.unroute('**/account/**');
      await context.setOffline(true);
      expect((await page.reload())?.fromServiceWorker()).toBe(true);
      await expect(page.locator('.cue-block')).toHaveCount(2);
      await button(page, 'Account').click();
      await expect(page.getByText(/can’t reach/)).toBeVisible();
      await page.keyboard.press('Escape');
      await page.locator('.cue-block').first().click();
      await button(page, 'Play cue').click();
      await expect(button(page, 'Playing…')).toBeVisible();
    });
  });

  test('returning to Studio cancels a pending redirect', async ({ page }) => {
    await accounts(page);
    await studio(page);
    let release!: () => void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/account/sign-in/social', async (route) => {
      await wait;
      await route.fulfill({ json: { url: 'https://accounts.google.com/select' } });
    });
    await button(page, 'Sign in').click();
    const pending = page.waitForRequest('**/account/sign-in/social');
    await consent(page);
    await pending;
    const aborted = page.waitForEvent('requestfailed', (req) =>
      req.url().endsWith('/sign-in/social'),
    );
    await page.keyboard.press('Escape');
    await aborted;
    release();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByLabel('Song title')).toBeEditable();
  });

  for (const locale of ['en', 'id']) {
    test(`@mobile @a11y consent, cancellation and keyboard focus in ${locale}`, async ({
      page,
    }, info) => {
      const api = await accounts(page);
      api.next = '';
      await openDemo(page);
      const id = locale === 'id';
      await setLocale(page, locale);
      const trigger = button(page, id ? 'Masuk' : 'Sign in');
      const touch = info.project.use.hasTouch;
      if (touch) await trigger.tap();
      else await trigger.press('Enter');
      const dialog = page.getByRole('dialog');
      const submit = button(page, id ? 'Lanjutkan dengan Google' : 'Continue with Google');
      await expect(submit).toBeDisabled();
      await expect(dialog.locator('.account-auth-card')).toBeVisible();
      await expect(button(page, id ? 'Kembali ke Studio' : 'Back to Studio')).toHaveClass(
        /\bsubtle\b/,
      );
      await expect(dialog.locator('.account-notice li').first()).toBeHidden();
      await info.attach('consent-' + locale, {
        body: await dialog.screenshot(),
        contentType: 'image/png',
      });
      await dialog.locator('summary').press('Enter');
      await expect(dialog.getByText(/30 (days|hari)/)).toBeVisible();
      expect(await dialog.locator('.account-notice li').count()).toBeGreaterThanOrEqual(3);
      expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
      await accessible(page);
      await page.keyboard.press('Escape');
      if (!touch) await expect(trigger).toBeFocused();
      await trigger.click();
      const box = dialog.getByRole('checkbox');
      if (touch) {
        await box.tap();
        await submit.tap();
      } else {
        await box.press('Space');
        await submit.press('Enter');
      }
      await expect(dialog.getByText(id ? /dibatalkan/ : /was cancelled/)).toBeVisible();
      await expect(submit).toBeDisabled();
      await expect(page.locator('.cue-block')).toHaveCount(2);
      await expect(page).toHaveURL(/\/studio$/);
      expect((await localData(page)).id).toBe(demo.project.id);
      await page.keyboard.press('Escape');
      api.user = 'ani';
      await trigger.click();
      await button(page, id ? 'Pengaturan' : 'Settings').click();
      await expect(dialog.getByRole('group').getByText('ani@example.test')).toBeVisible();
      await accessible(page);
      await button(page, id ? 'Hapus akun' : 'Delete account').click();
      const confirm = button(
        page,
        id ? 'Hapus akun secara permanen' : 'Permanently delete account',
      );
      await expect(confirm).toBeVisible();
      await accessible(page);
      if (touch) await confirm.tap();
      else await confirm.press('Enter');
      await expect(dialog.getByText(id ? /Akun dihapus/ : /Account deleted/)).toBeVisible();
      expect((await localData(page)).id).toBe(demo.project.id);
    });
  }
}

if (process.env.ACCOUNT_API_ORIGIN && process.env.STUDIO_SYNC === 'true') {
  test('Library clears the selected song and list on an owner change', async ({ page }) => {
    const api = await accounts(page);
    api.user = 'ani';
    const owners: string[] = [];
    await page.route('**/account/projects', (route) => {
      const owner = route.request().headers()['x-clickcue-account'];
      owners.push(owner);
      return route.fulfill({
        json:
          owner === 'ani'
            ? [
                {
                  id: 'song',
                  localId: 'local',
                  schema: 1,
                  head: 'v1',
                  title: 'First rehearsal',
                  updatedAt: '',
                },
              ]
            : [],
      });
    });
    await studio(page);
    await openAccount(page);
    await button(page, 'Open song').click();
    await expect(button(page, 'Cancel')).toBeFocused();
    api.user = 'budi';
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByText('No songs in this account yet.')).toBeVisible();
    await expect(page.getByText('First rehearsal')).toHaveCount(0);
    await expect(button(page, 'Cancel')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Library' })).toBeFocused();
    expect(owners).toEqual(['ani', 'budi']);
    expect(api.posts).toEqual([]);
  });
}
