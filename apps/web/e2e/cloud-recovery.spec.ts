import { readFile } from 'node:fs/promises';
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { parseMcue } from '../src/lib/mcue';
import {
  fileAction,
  test,
  expect,
  button,
  studio,
  demo,
  enterLive,
  drums,
  pick,
  openAccount,
  setLocale,
  expectTitle,
} from './fixtures';

import { server, enable, title, wake } from './cloudServer';

async function open(page: Page) {
  await openAccount(page);
  await button(page, 'Open song').click();
  const detail = page.getByRole('dialog', { name: 'Open song' });
  await expect(button(page, 'Cancel')).toBeFocused();
  await expect(button(page, 'Download .mcue backup')).toBeVisible();
  await detail.getByRole('button', { name: 'Open song' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(title(page)).toHaveValue(demo.project.song.title);
  await expect(page.locator('.song-status')).toHaveAttribute('data-sync', 'synced');
}

if (process.env.ACCOUNT_API_ORIGIN && process.env.STUDIO_SYNC === 'true') {
  for (const choice of ['Keep mine', 'Use theirs', 'Keep both']) {
    test('two offline devices resolve with ' + choice, async ({ page, browser, baseURL }) => {
      const cloud = server();
      await enable(page, cloud);
      const tablet = await browser.newPage({ baseURL, serviceWorkers: 'block' });
      try {
        await tablet.route('**/*', (route) =>
          route.request().url().startsWith(baseURL!) ? route.continue() : route.abort(),
        );
        await cloud.connect(tablet);
        await studio(tablet);
        await open(tablet);
        await expect(tablet.locator('.cue-block')).toHaveCount(2);
        expect(cloud.downloads).toHaveLength(2);
        for (const device of [page, tablet]) {
          cloud.offline.add(device);
          await title(device).fill(device === page ? 'Laptop' : 'Tablet');
          await wake(device);
          await expect(device.locator('.song-status')).toHaveAttribute('data-sync', 'waiting');
        }
        cloud.offline.delete(page);
        await wake(page);
        await expect(page.locator('.song-status')).toHaveAttribute('data-sync', 'synced');
        const project = cloud.projects.get(demo.project.id)!;
        expect(project.title).toBe('Laptop');
        cloud.offline.delete(tablet);
        await wake(tablet);
        await expect(tablet.locator('.song-status')).toHaveAttribute('data-sync', 'conflict');
        await title(tablet).fill('Tablet final');
        await wake(tablet);
        await expect(tablet.locator('.song-status')).toHaveAttribute('data-sync', 'conflict');
        await openAccount(tablet);
        await button(tablet, 'Review versions').click();
        await button(tablet, choice).click();
        await expect(button(tablet, 'Download .mcue backup')).toHaveCount(
          choice === 'Keep mine' ? 0 : 1,
        );
        await button(tablet, choice).click();
        await expect(tablet.getByRole('dialog')).toHaveCount(0);
        await expect(tablet.locator('.notice[role="status"]')).toContainText(
          choice === 'Keep mine' ? 'Kept your version' : 'Project opened.',
        );
        await expect(tablet.locator('.song-status')).toHaveAttribute('data-sync', 'synced');
        const expected =
          choice === 'Keep mine'
            ? 'Tablet final'
            : choice === 'Use theirs'
              ? 'Laptop'
              : 'Tablet final (2)';
        await expect(title(tablet)).toHaveValue(expected);
        expect(project.title).toBe(choice === 'Keep mine' ? 'Tablet final' : 'Laptop');
        expect([...cloud.versions.values()].map((r) => r.song.title)).toContain('Tablet final');
        if (choice === 'Keep both') {
          const copy = [...cloud.projects.values()].find((p) => p.id !== project.id);
          expect(copy?.title).toBe(expected);
          await title(tablet).fill('Second song');
          await wake(tablet);
          await expect.poll(() => copy?.title).toBe('Second song');
          expect(project.title).toBe('Laptop');
        } else {
          await openAccount(tablet);
          await button(tablet, 'Version history').click();
          const unchosen = choice === 'Keep mine' ? 'Laptop' : 'Tablet final';
          const index = project.revisions.findIndex(
            (r) => cloud.versions.get(r.id)?.song.title === unchosen,
          );
          expect(index).toBeGreaterThanOrEqual(0);
          await tablet.evaluate(async () => {
            const request = indexedDB.open('clickcue');
            await new Promise<void>((resolve) => {
              request.onsuccess = () => {
                const tx = request.result.transaction('tts', 'readwrite');
                tx.objectStore('tts').clear();
                tx.oncomplete = () => {
                  request.result.close();
                  resolve();
                };
              };
            });
          });
          await button(tablet, 'Restore as copy').nth(index).click();
          await expect(button(tablet, 'Download .mcue backup')).toBeVisible();
          await button(tablet, 'Restore as copy').click();
          await expect(title(tablet)).toHaveValue(unchosen);
          await expect(tablet.locator('.song-status')).toHaveAttribute('data-sync', 'off');
          expect(cloud.downloads).toHaveLength(4);
          await tablet.reload();
          await expect(title(tablet)).toHaveValue(unchosen);
          await tablet.locator('.cue-block').first().click();
          await button(tablet, 'Play cue').click();
          await expect(button(tablet, 'Playing…')).toBeVisible();
        }
        await tablet.goto('about:blank');
      } finally {
        await tablet.close();
      }
    });
  }

  test('a second tab can keep its own edit without overwriting the first tab', async ({
    page,
    context,
  }) => {
    const cloud = server();
    await enable(page, cloud);
    const second = await context.newPage();
    await second.route('**/*', (route) =>
      new URL(route.request().url()).origin === new URL(page.url()).origin
        ? route.continue()
        : route.abort(),
    );
    await cloud.connect(second);
    await second.goto(page.url());
    await expect(second.locator('.song-status')).toHaveAttribute('data-sync', 'synced');
    await title(page).fill('First tab');
    await wake(page);
    await expect(page.locator('.song-status')).toHaveAttribute('data-sync', 'synced');
    await title(second).fill('Second tab');
    await wake(second);
    await expect(second.locator('.song-status')).toHaveAttribute('data-sync', 'conflict');
    expect(cloud.projects.get(demo.project.id)?.title).toBe('First tab');
    await expect(title(page)).toHaveValue('First tab');
    await expect(title(second)).toHaveValue('Second tab');
    await openAccount(second);
    await button(second, 'Review versions').click();
    await button(second, 'Use theirs').click();
    await button(second, 'Use theirs').click();
    await expect(title(second)).toHaveValue('First tab');
    await second.goto('about:blank');
    await second.close();
  });

  test('updates wait in Live Mode and a renamed recording stays connected after loading', async ({
    page,
  }) => {
    const cloud = server();
    await enable(page, cloud);
    const project = cloud.projects.get(demo.project.id)!;
    const before = cloud.versions.get(project.head)!;
    await page.locator('.ref-lane .lane-empty-btn').click();
    await pick(page, 'Connect file', {
      name: 'renamed.wav',
      mimeType: 'audio/wav',
      buffer: await readFile(drums),
    });
    await expect(page.locator('.waveform-canvas')).toBeVisible();
    await enterLive(page);
    await button(page, 'Start').click();
    project.head = 'new-head';
    project.title = 'Remote';
    cloud.versions.set(project.head, { ...before, song: { ...before.song, title: 'Remote' } });
    await wake(page);
    await expect(page.locator('.song-status')).toHaveAttribute('data-sync', 'update');
    await openAccount(page);
    await expect(button(page, 'Load update')).toHaveCount(0);
    await expect(button(page, 'Review versions')).toHaveCount(0);
    await expect(page.getByText(/Stop playback and return/)).toBeVisible();
    await expect(page.getByText('Now playing')).toBeVisible();
    await page.keyboard.press('Escape');
    await button(page, 'Stop').click();
    await page.getByRole('tab', { name: 'Editor' }).click();
    await expect(title(page)).toHaveValue(demo.project.song.title);
    await openAccount(page);
    await button(page, 'Review versions').click();
    await expect(page.locator('.library-detail time')).toContainText('Saved');
    await button(page, 'Load update').click();
    const download = page.waitForEvent('download');
    await button(page, 'Download .mcue backup').click();
    const backup = parseMcue(await readFile(await (await download).path()));
    expect(backup.project.song.title).toBe(demo.project.song.title);
    expect(Object.keys(backup.audio)).toHaveLength(2);
    await button(page, 'Load update').click();
    await expect(title(page)).toHaveValue('Remote');
    await expect(page.locator('.waveform-canvas')).toBeVisible();
    expect(cloud.downloads).toEqual([]);
  });

  test('@mobile @a11y Indonesian cloud library, offline failure, newer schema and deletion', async ({
    page,
  }, info) => {
    const cloud = server();
    await enable(page, cloud);
    const project = cloud.projects.get(demo.project.id)!;
    await setLocale(page, 'id');
    const trigger = button(page, 'Akun');
    await trigger.press('Enter');
    await button(page, 'Pustaka').press('Enter');
    await expect(page.getByRole('heading', { name: 'Lagu di cloud 1' })).toBeVisible();
    await expect(page.getByText('Sedang dibuka')).toBeVisible();
    const versions = button(page, 'Riwayat versi');
    if (info.project.use.hasTouch) await versions.tap();
    else await versions.press('Enter');
    await expect(page.getByText('Versi terbaru')).toBeVisible();
    const dialog = page.getByRole('dialog', { name: 'Riwayat versi' });
    expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
    await info.attach('riwayat', { body: await dialog.screenshot(), contentType: 'image/png' });
    const scan = await new AxeBuilder({ page })
      .include('.account-page')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(scan.violations.map((v) => v.id)).toEqual([]);
    await button(page, 'Pulihkan salinan').press('Enter');
    await expect(button(page, 'Batal')).toBeFocused();
    cloud.offline.add(page);
    await button(page, 'Pulihkan salinan').click();
    await expect(
      page.getByRole('dialog', { name: 'Pulihkan salinan' }).getByRole('alert'),
    ).toContainText('Cloud tidak dapat diakses');
    await page.keyboard.press('Escape');
    await expect(button(page, 'Pulihkan salinan')).toBeFocused();
    await button(page, 'Kembali').click();
    await expect(button(page, 'Kelola sinkronisasi')).toBeFocused();
    await page.keyboard.press('Escape');
    cloud.offline.delete(page);
    project.schema = 2;
    await wake(page);
    await expect(page.locator('.song-status')).toHaveAttribute('data-sync', 'outdated');
    cloud.projects.clear();
    await wake(page);
    await expect(page.locator('.song-status')).toHaveAttribute('data-sync', 'removed');
    await openAccount(page, 'Pustaka', true);
    await button(page, 'Kelola sinkronisasi').click();
    await expect(button(page, 'Hentikan sinkronisasi')).toBeVisible();
    await expect(button(page, 'Coba sinkronkan lagi')).toHaveCount(0);
    await expect(button(page, 'Hapus salinan cloud')).toHaveCount(0);
    await button(page, 'Tutup').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.account-page')).toHaveCount(0);
    await expect(page.locator('.cue-block')).toHaveCount(2);
    await setLocale(page, 'en');
    await expectTitle(page, demo.project.song.title);
  });

  for (const locale of ['en', 'id']) {
    test(
      '@mobile @a11y Library layout and selection survive resizing in ' + locale,
      async ({ page }, info) => {
        const cloud = server();
        await enable(page, cloud);
        const current = cloud.projects.get(demo.project.id)!;
        const id = locale === 'id';
        for (let i = 1; i < 15; i++) {
          const key = 'song' + i;
          cloud.projects.set(key, {
            ...current,
            id: key,
            localId: key,
            title: i === 2 ? 'A'.repeat(120) : i === 1 ? current.title : 'Rehearsal ' + i,
            updatedAt: i === 1 ? 'not a date' : i === 2 ? '' : current.updatedAt,
            schema: i === 3 ? 2 : 1,
          });
        }
        let lists = 0;
        page.on('request', (request) => {
          if (new URL(request.url()).pathname === '/account/projects') lists++;
        });
        await setLocale(page, locale);
        await openAccount(page, id ? 'Pustaka' : 'Library', id);
        const rows = page.locator('.cloud-library tbody tr');
        await expect(rows).toHaveCount(15);
        await expect(page.locator('.cloud-library .cloud-count')).toHaveText('15');
        await expect(rows.first().locator('.cloud-song-name svg')).toBeVisible();
        await expect(rows.first()).toContainText(id ? 'Sedang dibuka' : 'Current');
        await expect(rows.nth(1)).toContainText(current.title);
        await expect(rows.nth(1).getByRole('button')).toHaveAccessibleDescription(
          current.title + ' 2 / 15',
        );
        await expect(rows.nth(1).locator('time')).toHaveCount(0);
        await expect(rows.nth(2).locator('time')).toHaveCount(0);
        await expect(rows.nth(3).getByRole('button')).toHaveCount(0);
        await expect(rows.nth(3)).toContainText(id ? 'Perbarui ClickCue' : 'Update ClickCue');
        await expect(rows.last().locator('time')).toContainText(id ? 'Disimpan' : 'Saved');
        const capture = async (name: string) =>
          info.attach(name + '-' + locale, {
            body: await page.screenshot(),
            contentType: 'image/png',
          });
        await capture('library');
        const scan = await new AxeBuilder({ page })
          .include('.account-page')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(scan.violations.map((v) => v.id)).toEqual([]);
        const last = rows.last().getByRole('button');
        await expect(last.locator('svg')).toBeVisible();
        for (const width of [1920, 1366, 920, 768, 390, 320]) {
          await page.setViewportSize({ width, height: 768 });
          await last.focus();
          await last.scrollIntoViewIfNeeded();
          await expect(last).toBeInViewport({ ratio: 1 });
          expect(
            await last.evaluate(
              (b) =>
                b.getBoundingClientRect().height >= 44 &&
                b.getBoundingClientRect().bottom + 3 <=
                  document.querySelector('.account-scroll')!.getBoundingClientRect().bottom,
            ),
          ).toBe(true);
          expect(
            await page.locator('.account-scroll').evaluate((d) => d.scrollWidth <= d.clientWidth),
          ).toBe(true);
        }
        if (info.project.use.hasTouch) await last.tap();
        else await last.press('Enter');
        const cancel = button(page, id ? 'Batal' : 'Cancel');
        await expect(cancel).toBeFocused();
        for (const width of [1366, 390, 320]) {
          await page.setViewportSize({ width, height: 768 });
          await expect(page.locator('.library-detail')).toContainText('Rehearsal 14');
          await expect(cancel).toBeFocused();
        }
        await page.keyboard.press('Escape');
        await expect(last).toBeFocused();
        await expect(last).toBeInViewport({ ratio: 1 });
        expect(lists).toBe(1);
        await page.setViewportSize(info.project.use.viewport!);
        await button(page, id ? 'Riwayat versi' : 'Version history').click();
        await button(page, id ? 'Pulihkan salinan' : 'Restore as copy').click();
        await expect(cancel).toBeFocused();
        await capture('recovery');
        await cancel.click();
        await expect(button(page, id ? 'Pulihkan salinan' : 'Restore as copy')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(button(page, id ? 'Riwayat versi' : 'Version history')).toBeFocused();
        await page.keyboard.press('Escape');
        await expectTitle(page, current.title);
      },
    );
  }

  test('Library distinguishes unavailable, expired and rejected lists from an empty collection', async ({
    page,
  }) => {
    const cloud = server();
    await cloud.connect(page);
    await studio(page);
    let reads = 0;
    await page.route('**/account/projects', (route) => {
      const status = [503, 401, 422][reads++];
      return route.fulfill({ status, json: { code: 'REJECTED' } });
    });
    for (const reason of [/Can’t reach the cloud/, /Sign in again/, /couldn’t sync/]) {
      await openAccount(page);
      const library = page.getByRole('region', { name: 'Cloud songs' });
      await expect(library.getByRole('alert')).toHaveText(reason);
      await expect(library.getByRole('heading')).toHaveText('Cloud songs');
      await expect(library).not.toContainText('No songs');
      await button(page, 'Back to Studio').click();
      await expect(title(page)).toHaveValue('New Song');
    }
    expect(reads).toBe(3);
  });

  test('cancel a pending download, back up the local song and open once', async ({ page }) => {
    const cloud = server();
    await enable(page, cloud);
    page.once('dialog', (d) => d.accept());
    await fileAction(page, 'New');
    await expect(title(page)).toHaveValue('New Song');
    await title(page).fill(demo.project.song.title);
    await openAccount(page);
    await expect(page.locator('.song-sync')).toContainText('Sync is off');
    await expect(page.getByText('Current', { exact: true })).toHaveCount(0);
    const openRow = page.getByRole('table').getByRole('button', { name: 'Open song' });
    await openRow.click();
    const detail = page.getByRole('dialog', { name: 'Open song' });
    const confirm = detail.getByRole('button', { name: 'Open song' });
    const download = page.waitForEvent('download');
    await button(page, 'Download .mcue backup').click();
    const local = parseMcue(await readFile(await (await download).path()));
    expect(local.project.id).not.toBe(demo.project.id);
    let release!: () => void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    let requests = 0;
    await page.route('**/account/projects/*/revisions/*', async (route) => {
      requests++;
      await wait;
      await route.fallback();
    });
    await confirm.click();
    await expect.poll(() => requests).toBe(1);
    await expect(confirm).toBeDisabled();
    await expect(confirm).toHaveCSS('opacity', '1');
    await expect(confirm).toHaveCSS('color', 'rgb(148, 163, 184)');
    await expect(detail.getByRole('status')).toHaveText('Loading…');
    await button(page, 'Cancel').click();
    await expect(openRow).toBeFocused();
    release();
    await button(page, 'Back to Studio').click();
    await expect(page.locator('.cue-block')).toHaveCount(0);
    await expect(page.locator('.song-status')).toHaveAttribute('data-sync', 'off');
    await open(page);
    await expect(page.locator('.cue-block')).toHaveCount(2);
    expect(requests).toBe(2);
  });
}
