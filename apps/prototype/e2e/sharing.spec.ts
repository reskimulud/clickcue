import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { parseMcue } from '../../web/src/lib/mcue';
import { button, demo, drums, expect, pick, test } from '../../web/e2e/fixtures';
import { bundle } from './bundle';
import { connect, rename, replaceSong, secondDevice, sync, title } from './devices';
import { cloudSongs, localData, newAccount, openSavedDemo, signIn } from './helpers';

const [script, styles] = bundle('shareDialogPage.tsx');
const song = demo.project.song.title;
const dialog = (page: Page) => page.getByRole('dialog', { name: /Share this song|Bagikan lagu/ });
const gone = 'This link no longer works. Ask the person who sent it for a new one.';

async function openDialog(page: Page) {
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: script });
  await page.evaluate(() =>
    (window as unknown as { openShareDialog: () => Promise<void> }).openShareDialog(),
  );
  await expect(dialog(page)).toBeVisible();
}

/** A signed-in owner with the synced demo and the dialog open. */
async function owner(page: Page) {
  await openSavedDemo(page);
  await signIn(page, newAccount());
  await connect(page);
  expect(await sync(page, 'enable')).toBe('synced');
  await openDialog(page);
}

async function createLink(page: Page, previous = '') {
  await button(page, 'Create link').click();
  const field = page.getByLabel('Share link');
  await expect(field).not.toHaveValue(previous);
  await expect(field).toHaveValue(/\/shared#[\w-]{32}$/);
  return field.inputValue();
}

async function accessible(page: Page, scope: string) {
  const { violations } = await new AxeBuilder({ page })
    .include(scope)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
}

test('a band member opens a copy without an account and cannot change the original', async ({
  page: laptop,
  browser,
  baseURL,
}) => {
  await owner(laptop);
  const preview = await dialog(laptop).locator('.song-summary').innerText();
  expect(preview).toContain('Stage Drums.wav');
  expect(preview).toContain('Recordings are not included.');
  const link = await createLink(laptop);
  const cloud = await cloudSongs(laptop);
  const original = await localData(laptop);

  const phone = await secondDevice(browser, baseURL!);
  await expect.poll(() => localData(phone)).toContain('New Song');
  const before = await localData(phone);
  const requests: string[] = [];
  phone.on('request', (request) => requests.push(`${request.method()} ${request.url()}`));
  await phone.goto(link);
  await expect(phone.getByRole('heading', { name: song })).toBeVisible();
  // The owner saw exactly this, and reading it leaves the phone as it was.
  expect(await phone.locator('.song-summary').innerText()).toBe(preview);
  expect(await localData(phone)).toBe(before);

  await expect(phone.locator('.shared-warning')).toContainText('replaces “New Song”');
  await button(phone, 'Open a copy in Studio').click();
  await expect(phone).toHaveURL('/studio');
  await expect(title(phone)).toHaveValue(song);
  // Browsers keep the part after # to themselves, and the page only reads.
  const code = link.split('#')[1];
  expect(requests.filter((request) => request.includes('/account/')).length).toBeGreaterThan(2);
  expect(requests.filter((request) => !request.startsWith('GET '))).toEqual([]);
  expect(requests.filter((r) => r.includes(code) && !r.endsWith(`/shared#${code}`))).toEqual([]);

  await phone.context().setOffline(true);
  await phone.locator('.cue-block').first().click();
  await button(phone, 'Play cue').click();
  await expect(button(phone, 'Playing…')).toBeVisible();
  await phone.locator('.ref-lane .lane-empty-btn').click();
  await pick(phone, 'Connect file', drums);
  await expect(phone.locator('.waveform-canvas')).toBeVisible();
  await rename(phone, 'Phone version');
  await phone.context().setOffline(false);

  expect(await localData(laptop)).toBe(original);
  expect(await cloudSongs(laptop)).toEqual(cloud);
  expect(await sync(laptop, 'run')).toBe('synced');

  // On the owner's own device the copy is a separate song as well.
  await laptop.goto(link);
  await button(laptop, 'Open a copy in Studio').click();
  await expect(laptop).toHaveURL('/studio');
  await rename(laptop, 'Owner’s copy');
  await connect(laptop);
  expect(await cloudSongs(laptop)).toEqual(cloud);
  await replaceSong(laptop, 'open', song);
  await expect(title(laptop)).toHaveValue(song);
  expect(await sync(laptop, 'run')).toBe('synced');
  await phone.context().close();
});

test('revoked, expired and wrong links open nothing', async ({ page, browser, baseURL }) => {
  await owner(page);
  const revoked = await createLink(page);
  const expired = await createLink(page, revoked);
  const phone = await secondDevice(browser, baseURL!);
  await signIn(phone, newAccount());
  const before = await localData(phone);
  await phone.goto(revoked);
  await expect(button(phone, 'Open a copy in Studio')).toBeVisible();

  // The older link is the last one in the list.
  await expect(dialog(page).getByRole('listitem').filter({ hasText: 'Created' })).toHaveCount(2);
  await dialog(page)
    .getByRole('button', { name: /^Revoke/ })
    .last()
    .click();
  await expect(dialog(page).getByRole('status')).toContainText('already saved stay with them');
  // The newer link cannot be shown again, so revoking another one keeps it.
  await expect(page.getByLabel('Share link')).toHaveValue(expired);
  await button(phone, 'Open a copy in Studio').click();
  await expect(phone.getByRole('alert')).toHaveText(gone);

  await phone.goto(expired);
  await expect(button(phone, 'Open a copy in Studio')).toBeVisible();
  const id = createHash('sha256').update(expired.split('#')[1]).digest('hex');
  await phone.request.post(`/test/expire/${id}`);
  for (const link of [expired, revoked, '/shared', '/shared#guess']) {
    await phone.goto('about:blank');
    await phone.goto(link);
    await expect(phone.getByRole('alert')).toHaveText(gone);
    await expect(phone.getByText(song)).toHaveCount(0);
  }
  await phone.goto('/studio');
  expect(await localData(phone)).toBe(before);

  await button(page, 'Close').click();
  await openDialog(page);
  await expect(dialog(page).getByText('Active links')).toHaveCount(0);
  await phone.context().close();
});

test('a shared song and the song it would replace can be saved as files', async ({
  page,
  browser,
  baseURL,
}) => {
  await owner(page);
  const link = await createLink(page);
  const phone = await secondDevice(browser, baseURL!);
  await rename(phone, 'My $& song');
  const before = await localData(phone);
  async function download(name: string) {
    const file = phone.waitForEvent('download');
    await button(phone, name).click();
    return parseMcue(readFileSync(await (await file).path()));
  }
  await phone.goto(link);
  const { project, audio } = await download('Save as .mcue');
  expect(project.song.title).toBe(song);
  expect(project.id).not.toBe(demo.project.id);
  expect(
    Object.values(audio)
      .map(({ base64 }) => base64)
      .sort(),
  ).toEqual(
    Object.values(demo.audio)
      .map(({ base64 }) => base64)
      .sort(),
  );
  expect(await localData(phone)).toBe(before);
  // An edit in another tab after this page opened belongs in the backup too.
  const studio = await phone.context().newPage();
  await studio.goto('/studio');
  await rename(studio, 'Edited since');
  const backup = await download('Save “My $& song” as .mcue first');
  expect(backup.project.song.title).toBe('Edited since');
  await phone.context().close();
});

/** Makes the shared page wait for this device's storage until the test answers for it. */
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

test('a copy opens only once the song it would replace is known', async ({
  page,
  browser,
  baseURL,
}) => {
  await owner(page);
  const link = await createLink(page);
  const phone = await secondDevice(browser, baseURL!);
  await rename(phone, 'Only on this phone');
  const answer = await holdStorage(phone);
  await phone.goto(link);
  await expect(phone.getByRole('heading', { name: song })).toBeVisible();
  const open = button(phone, 'Open a copy in Studio');
  await expect(open).toBeDisabled();

  await answer(false);
  await expect(phone.getByRole('alert')).toContainText('cannot check');
  await expect(open).toBeDisabled();
  await accessible(phone, '.shared-page');
  const file = phone.waitForEvent('download');
  await button(phone, 'Save as .mcue').click();
  expect(parseMcue(readFileSync(await (await file).path())).project.song.title).toBe(song);
  await button(phone, 'Try again').click();
  await expect(open).toBeDisabled();

  await answer(true);
  await button(phone, 'Try again').click();
  await expect(phone.locator('.shared-warning')).toContainText('replaces “Only on this phone”');
  await expect(phone.getByRole('alert')).toHaveCount(0);
  await expect(open).toBeEnabled();
  await phone.goto('/studio');
  await expect(title(phone)).toHaveValue('Only on this phone');
  await phone.context().close();
});

test('sharing works by keyboard, on a phone, in Indonesian and after an outage', async ({
  page,
}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await owner(page);
  await accessible(page, '.share-dialog');
  await page.getByLabel('Link works for').focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  const field = page.getByLabel('Share link');
  await expect(field).toHaveValue(/#/);
  const link = await field.inputValue();
  await button(page, 'Copy link').press('Enter');
  await expect(dialog(page).getByRole('status')).toHaveText('Link copied.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await accessible(page, '.share-dialog');

  await page.context().setOffline(true);
  await dialog(page)
    .getByRole('button', { name: /^Revoke/ })
    .press('Enter');
  await expect(dialog(page).getByRole('status')).toContainText('cannot be reached');
  await page.context().setOffline(false);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await openDialog(page);
  await expect(dialog(page).getByText('Active links')).toBeVisible();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth);
  await page.route('**/account/shared', (route) => route.abort());
  await page.goto(link);
  await expect(page.getByRole('alert')).toContainText('Check your connection');
  await page.unroute('**/account/shared');
  await button(page, 'Try again').click();
  await expect(page.getByRole('heading', { name: song })).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(390);
  await accessible(page, '.shared-page');

  await page.getByLabel('Language').selectOption('id');
  await expect(button(page, 'Buka salinan di Studio')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  expect(await overflow()).toBeLessThanOrEqual(390);
  await page.goto('/studio');
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await openDialog(page);
  await expect(button(page, 'Buat tautan')).toBeVisible();
});
