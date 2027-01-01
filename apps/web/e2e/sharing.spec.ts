import { readFile } from 'node:fs/promises';
import type { Browser, Page } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { parseMcue } from '../src/lib/mcue';
import { test, expect, button, studio, demo, drums, pick, openAccount, setTitle } from './fixtures';
import { server, enable, title } from './cloudServer';

const open = 'Open a copy in Studio';
const gone = 'This link no longer works. Ask the person who sent it for a new one.';
async function owner(page: Page, edit?: string) {
  const cloud = server();
  await enable(page, cloud);
  if (edit) await setTitle(page, edit);
  if (
    await page
      .locator('.compact-title-btn')
      .isVisible()
      .catch(() => false)
  ) {
    await page.locator('.compact-title-btn').click();
    await button(page, 'Share this song').click();
  } else {
    await button(page, 'Song actions').click();
    await button(page, 'Share this song').press('Enter');
  }
  await expect(button(page, 'Create link')).toBeVisible();
  return cloud;
}

async function create(page: Page) {
  const field = page.getByLabel('Share link');
  const before = (await field.count()) ? await field.inputValue() : '';
  await button(page, 'Create link').click();
  await expect(field).toHaveValue(/\/shared#[\w-]{32}$/);
  await expect(field).not.toHaveValue(before);
  return field.inputValue();
}

async function recipient(
  browser: Browser,
  baseURL: string | undefined,
  cloud: ReturnType<typeof server>,
) {
  const phone = await browser.newPage({ baseURL, serviceWorkers: 'block' });
  await phone.route('**/*', (route) =>
    route.request().url().startsWith(baseURL!) ? route.continue() : route.abort(),
  );
  await phone.addInitScript(() => Reflect.deleteProperty(window, 'showOpenFilePicker'));
  await cloud.connect(phone);
  return phone;
}

async function download(page: Page, name: string) {
  const file = page.waitForEvent('download');
  await button(page, name).click();
  return parseMcue(await readFile(await (await file).path()));
}

async function local(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('clickcue');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      const tx = db.transaction(['kv', 'tts'], 'readonly');
      const song = tx.objectStore('kv').get('current');
      const keys = tx.objectStore('tts').getAllKeys();
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
      });
      return { song: song.result, keys: keys.result };
    } finally {
      db.close();
    }
  });
}
async function accessible(page: Page, selector: string) {
  const scan = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(scan.violations.map((v) => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
async function holdStorage(page: Page) {
  await page.addInitScript(() => {
    if (window.location.pathname !== '/shared') return;
    const { open } = IDBFactory.prototype;
    let works: boolean | undefined;
    let waiting: (() => void)[] = [];
    IDBFactory.prototype.open = function (...args) {
      const request: { result?: IDBDatabase; onsuccess?: () => void; onerror?: () => void } = {};
      const answer = (ok = works) => {
        if (!ok) return request.onerror!();
        const real = open.apply(this, args);
        real.onsuccess = () => {
          request.result = real.result;
          request.onsuccess!();
        };
      };
      if (works === undefined) waiting.push(answer);
      else setTimeout(answer, 0, works);
      return request as unknown as IDBOpenDBRequest;
    };
    const answerStorage = (next: boolean) => {
      works = next;
      for (const answer of waiting) answer();
      waiting = [];
    };
    Object.assign(window, { answerStorage });
  });
  return (works: boolean) =>
    page.evaluate(
      (next) => (window as unknown as { answerStorage: (v: boolean) => void }).answerStorage(next),
      works,
    );
}

if (
  process.env.STUDIO_SHARING === 'true' &&
  process.env.STUDIO_SYNC === 'true' &&
  process.env.ACCOUNT_API_ORIGIN
) {
  test('flush edits before preview, download both files and sync an independent copy', async ({
    page,
    browser,
    baseURL,
  }) => {
    const edited = 'Evening set';
    const cloud = await owner(page, edited);
    const preview = await page.locator('.snapshot-summary').innerText();
    expect(preview).toContain('Stage Drums.wav');
    await expect(page.locator('.snapshot-preview')).toContainText(edited);
    const link = await create(page);
    const original = structuredClone(cloud.projects.get(demo.project.id));
    expect(original?.title).toBe(edited);
    const phone = await recipient(browser, baseURL, cloud);
    try {
      await studio(phone);
      await title(phone).fill('My $& song');
      await expect.poll(async () => (await local(phone)).song?.song.title).toBe('My $& song');
      const before = await local(phone);
      const traffic: string[] = [];
      phone.on('request', (req) => traffic.push(req.method() + ' ' + req.url().split('#')[0]));
      const response = await phone.goto(link);
      expect(response!.headers()['referrer-policy']).toBe('no-referrer');
      await expect(phone.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
      await expect(phone.getByRole('heading', { name: edited })).toBeVisible();
      expect(await phone.locator('.snapshot-summary').innerText()).toBe(preview);
      await expect(button(phone, open)).toBeEnabled();
      expect(await local(phone)).toEqual(before);
      const file = await download(phone, 'Save as .mcue');
      expect(file.project.id).not.toBe(demo.project.id);
      expect(file.audio).toEqual(demo.audio);
      const backup = await download(phone, 'Save “My $& song” as .mcue first');
      expect(backup.project.song.title).toBe('My $& song');
      expect(await local(phone)).toEqual(before);
      expect(
        traffic.every((item) => item.startsWith('GET ') && !item.includes(link.split('#')[1])),
      ).toBe(true);
      await button(phone, open).click();
      await expect(phone).toHaveURL('/studio');
      await expect(title(phone)).toHaveValue(edited);
      const copy = (await local(phone)).song;
      expect(copy.id).not.toBe(demo.project.id);
      await phone.context().setOffline(true);
      await phone.locator('.cue-block').first().click();
      await button(phone, 'Play cue').click();
      await expect(button(phone, 'Playing…')).toBeVisible();
      await phone.locator('.ref-lane .lane-empty-btn').click();
      await pick(phone, 'Connect file', drums);
      await expect(phone.locator('.waveform-canvas')).toBeVisible();
      await title(phone).fill('My own arrangement');
      await phone.context().setOffline(false);
      await openAccount(phone);
      await button(phone, 'Set up sync').click();
      await button(phone, 'Sync this song').click();
      await expect.poll(() => cloud.projects.get(copy.id)?.title).toBe('My own arrangement');
      expect(cloud.projects.get(demo.project.id)).toEqual(original);
      expect(JSON.stringify(cloud.versions.get(cloud.projects.get(copy.id)!.head))).not.toContain(
        'audio/wav',
      );
      await phone.goto('about:blank');
    } finally {
      await phone.close();
    }
  });

  test('another tab edits after the preview and prevents replacement until checked again', async ({
    page,
    context,
  }) => {
    const cloud = await owner(page);
    const link = await create(page);
    await page.goto(link);
    await expect(button(page, open)).toBeEnabled();
    const second = await context.newPage();
    await second.route('**/*', (route) =>
      route.request().url().startsWith(new URL(link).origin) ? route.continue() : route.abort(),
    );
    await cloud.connect(second);
    await second.goto('/studio');
    await title(second).fill('Changed on stage');
    await expect.poll(async () => (await local(page)).song.song.title).toBe('Changed on stage');
    await second.goto('about:blank');
    await second.close();
    await button(page, open).click();
    await expect(page.getByText(/Another tab changed/)).toBeVisible();
    await expect(page.locator('.shared-warning')).toContainText('Changed on stage');
    expect((await local(page)).song.id).toBe(demo.project.id);
    expect(
      (await download(page, 'Save “Changed on stage” as .mcue first')).project.song.title,
    ).toBe('Changed on stage');
    await button(page, open).click();
    await expect(page).toHaveURL('/studio');
    await expect(title(page)).toHaveValue(demo.project.song.title);
    expect((await local(page)).song.id).not.toBe(demo.project.id);
    await expect(page.locator('.song-status')).toHaveAttribute('data-sync', 'off');
  });

  test('revoking during clip downloads prevents partial writes, and wrong or expired links reveal nothing', async ({
    page,
    browser,
    baseURL,
  }) => {
    const cloud = await owner(page);
    const link = await create(page);
    const later = await create(page);
    const phone = await recipient(browser, baseURL, cloud);
    try {
      await studio(phone);
      await expect.poll(async () => (await local(phone)).song?.song.title).toBe('New Song');
      const before = await local(phone);
      await phone.goto(link);
      let release!: () => void;
      const barrier = new Promise<void>((done) => {
        release = done;
      });
      await phone.route('**/account/shared/clips/*', async (route) => {
        await barrier;
        await route.fallback();
      });
      const pending = phone.waitForRequest('**/account/shared/clips/*');
      await button(phone, open).click();
      await pending;
      await page
        .getByRole('button', { name: /^Revoke/ })
        .last()
        .click();
      await expect(page.locator('.snapshot-dialog [role=status]')).toContainText('already saved');
      await expect(page.getByLabel('Share link')).toHaveValue(later);
      release();
      await expect(phone.locator('.shared-page [role=alert]')).toHaveText(gone);
      expect(await local(phone)).toEqual(before);
      cloud.shares.get(later.split('#')[1])!.expiresAt = new Date(0).toISOString();
      for (const url of [later, link, '/shared', '/shared#wrong']) {
        await phone.goto(url);
        await expect(phone.locator('.shared-page [role=alert]')).toHaveText(gone);
        await expect(phone.getByText(demo.project.song.title)).toHaveCount(0);
      }
    } finally {
      await phone.close();
    }
  });

  test('blocked storage only disables opening and the local check can be retried', async ({
    page,
  }) => {
    await owner(page);
    const link = await create(page);
    const answer = await holdStorage(page);
    await page.goto(link);
    await expect(button(page, open)).toBeDisabled();
    const file = await download(page, 'Save as .mcue');
    expect(file.project.song.title).toBe(demo.project.song.title);
    await answer(false);
    await expect(page.locator('.shared-page [role=alert]')).toContainText('cannot check');
    await expect(button(page, open)).toBeDisabled();
    await accessible(page, '.shared-page');
    expect((await download(page, 'Save as .mcue')).audio).toEqual(demo.audio);
    await answer(true);
    await button(page, 'Try again').click();
    await expect(button(page, open)).toBeEnabled();
    await expect(page.locator('.shared-warning')).toContainText(demo.project.song.title);
  });

  test('@mobile @a11y keyboard, clipboard, connectivity and Indonesian sharing', async ({
    page,
    context,
  }, info) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const cloud = await owner(page);
    await accessible(page, '.snapshot-dialog');
    await info.attach('preview', {
      body: await page.locator('.snapshot-dialog').screenshot(),
      contentType: 'image/png',
    });
    await page.getByLabel('Link works for').focus();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    const field = page.getByLabel('Share link');
    await expect(field).toHaveValue(/shared#[\w-]{32}$/);
    const link = await field.inputValue();
    await button(page, 'Copy link').press('Enter');
    await expect(page.locator('.snapshot-dialog [role=status]')).toContainText('Link copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
    cloud.offline.add(page);
    await page
      .locator('.snapshot-dialog')
      .getByRole('button', { name: /^Revoke/ })
      .press('Enter');
    await expect(page.locator('.snapshot-dialog [role=status]')).toContainText('cannot be reached');
    cloud.offline.delete(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('.snapshot-dialog')).toHaveCount(0);
    await page.route('**/account/shared', (route) => route.abort());
    await page.goto(link);
    await expect(page.locator('.shared-page [role=alert]')).toContainText('cannot be reached');
    await page.unroute('**/account/shared');
    await button(page, 'Try again').click();
    await expect(button(page, open)).toBeEnabled();
    await page.getByLabel('Language').selectOption('id');
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(button(page, 'Buka salinan di Studio')).toBeEnabled();
    await accessible(page, '.shared-page');
    await info.attach('recipient', {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    });
    await page.goto('/studio');
    if (
      await page
        .locator('.compact-title-btn')
        .isVisible()
        .catch(() => false)
    ) {
      await page.locator('.compact-title-btn').click();
      await button(page, 'Bagikan lagu ini').click();
    } else {
      await button(page, 'Tindakan lagu').click();
      await button(page, 'Bagikan lagu ini').click();
    }
    const createButton = button(page, 'Buat tautan');
    if (info.project.use.hasTouch) await createButton.tap();
    else await createButton.click();
    await expect(page.getByLabel('Tautan berbagi')).toHaveValue(/shared#[\w-]{32}$/);
  });

  test('conflicting edits block link creation until the owner chooses a version', async ({
    page,
  }) => {
    const cloud = server();
    await enable(page, cloud);
    const project = cloud.projects.get(demo.project.id)!;
    const other = structuredClone(cloud.versions.get(project.head)!);
    other.parent = project.head;
    other.id = crypto.randomUUID();
    other.song.title = 'Another version';
    cloud.versions.set(other.id, other);
    project.head = other.id;
    await title(page).fill('Local edit');
    await button(page, 'Song actions').click();
    await button(page, 'Share this song').click();
    await expect(page.locator('.snapshot-dialog [role=status]')).toContainText(
      'Choose a version first',
    );
    await expect(button(page, 'Create link')).toHaveCount(0);
    expect(cloud.shares.size).toBe(0);
  });

  test('a first visit needs no session and saves neither a project nor clips', async ({
    page,
    browser,
    baseURL,
  }) => {
    const cloud = await owner(page);
    const phone = await recipient(browser, baseURL, cloud);
    try {
      const requests: string[] = [];
      phone.on('request', (req) => {
        const path = new URL(req.url()).pathname;
        if (path.startsWith('/account/')) requests.push(path);
      });
      await phone.goto(await create(page));
      await expect(button(phone, open)).toBeEnabled();
      await expect(phone.locator('.shared-warning')).toHaveCount(0);
      expect(requests).toEqual(['/account/shared']);
      expect(await local(phone)).toEqual({ song: undefined, keys: [] });
      await download(phone, 'Save as .mcue');
      expect(await local(phone)).toEqual({ song: undefined, keys: [] });
    } finally {
      await phone.close();
    }
  });
}

if (process.env.STUDIO_SHARING !== 'true') {
  test('disabled sharing keeps links private and makes no account requests', async ({ page }) => {
    const calls: string[] = [];
    page.on('request', (req) => {
      const path = new URL(req.url()).pathname;
      if (path.startsWith('/account/')) calls.push(path);
    });
    await page.goto('/shared#' + 'a'.repeat(32));
    await expect(page.getByText('Song sharing is unavailable on this site.')).toBeVisible();
    await page.getByLabel('Language').selectOption('id');
    await expect(page.getByText('Berbagi lagu tidak tersedia di situs ini.')).toBeVisible();
    await expect(button(page, open)).toHaveCount(0);
    expect(calls).toEqual([]);
  });
}
