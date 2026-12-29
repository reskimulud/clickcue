import { readFile } from 'node:fs/promises';
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { parseMcue } from '../src/lib/mcue';
import { test, expect, button, studio, demo, enterLive, drums, pick } from './fixtures';

import { server, enable, title, wake } from './cloudServer';

async function open(page: Page) {
  await button(page, 'Account').click();
  await button(page, 'Cloud songs').click();
  await button(page, 'Open song').click();
  await button(page, 'Open song').click();
  await expect(title(page)).toHaveValue(demo.project.song.title);
  await expect(button(page, 'Account')).toHaveAttribute('data-sync', 'synced');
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
          await expect(button(device, 'Account')).toHaveAttribute('data-sync', 'waiting');
        }
        cloud.offline.delete(page);
        await wake(page);
        await expect(button(page, 'Account')).toHaveAttribute('data-sync', 'synced');
        const project = cloud.projects.get(demo.project.id)!;
        expect(project.title).toBe('Laptop');
        cloud.offline.delete(tablet);
        await wake(tablet);
        await expect(button(tablet, 'Account')).toHaveAttribute('data-sync', 'conflict');
        await title(tablet).fill('Tablet final');
        await wake(tablet);
        await expect(button(tablet, 'Account')).toHaveAttribute('data-sync', 'conflict');
        await button(tablet, 'Account').click();
        await button(tablet, choice).click();
        await button(tablet, choice).click();
        await expect(tablet.getByRole('dialog')).toBeHidden();
        await expect(button(tablet, 'Account')).toHaveAttribute('data-sync', 'synced');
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
          await button(tablet, 'Account').click();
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
          await button(tablet, 'Restore as copy').click();
          await expect(title(tablet)).toHaveValue(unchosen);
          await expect(button(tablet, 'Account')).toHaveAttribute('data-sync', 'off');
          expect(cloud.downloads).toHaveLength(4);
          await tablet.reload();
          await expect(title(tablet)).toHaveValue(unchosen);
          await tablet.locator('.cue-block').first().click();
          await button(tablet, 'Play cue').click();
          await expect(button(tablet, 'Playing…')).toBeVisible();
        }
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
    await expect(button(second, 'Account')).toHaveAttribute('data-sync', 'synced');
    await title(page).fill('First tab');
    await wake(page);
    await expect(button(page, 'Account')).toHaveAttribute('data-sync', 'synced');
    await title(second).fill('Second tab');
    await wake(second);
    await expect(button(second, 'Account')).toHaveAttribute('data-sync', 'conflict');
    expect(cloud.projects.get(demo.project.id)?.title).toBe('First tab');
    await expect(title(page)).toHaveValue('First tab');
    await expect(title(second)).toHaveValue('Second tab');
    await button(second, 'Account').click();
    await button(second, 'Use theirs').click();
    await button(second, 'Use theirs').click();
    await expect(title(second)).toHaveValue('First tab');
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
    await expect(button(page, 'Account')).toHaveAttribute('data-sync', 'update');
    await button(page, 'Account').click();
    await expect(button(page, 'Load update')).toHaveCount(0);
    await expect(page.getByText('Now playing')).toBeVisible();
    await page.keyboard.press('Escape');
    await button(page, 'Stop').click();
    await page.getByRole('tab', { name: 'Editor' }).click();
    await expect(title(page)).toHaveValue(demo.project.song.title);
    await button(page, 'Account').click();
    await expect(page.locator('.cloud-library time')).toContainText('Saved');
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
    await page.locator('.lang-toggle select').selectOption('id');
    const trigger = button(page, 'Akun');
    await trigger.press('Enter');
    const songs = button(page, 'Lagu di cloud');
    if (info.project.use.hasTouch) await songs.tap();
    else await songs.press('Enter');
    await expect(page.getByText('Sedang dibuka')).toBeVisible();
    await button(page, 'Riwayat versi').click();
    await expect(page.getByText('Versi terbaru')).toBeVisible();
    const dialog = page.getByRole('dialog');
    expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
    await info.attach('riwayat', { body: await dialog.screenshot(), contentType: 'image/png' });
    const scan = await new AxeBuilder({ page })
      .include('.account-dialog')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(scan.violations.map((v) => v.id)).toEqual([]);
    await button(page, 'Pulihkan salinan').press('Enter');
    await expect(button(page, 'Batal')).toBeFocused();
    cloud.offline.add(page);
    await button(page, 'Pulihkan salinan').click();
    await expect(dialog.getByRole('alert')).toContainText('Cloud tidak dapat diakses');
    await page.keyboard.press('Escape');
    cloud.offline.delete(page);
    project.schema = 2;
    await wake(page);
    await expect(trigger).toHaveAttribute('data-sync', 'outdated');
    cloud.projects.clear();
    await wake(page);
    await expect(trigger).toHaveAttribute('data-sync', 'removed');
    await expect(page.locator('.cue-block')).toHaveCount(2);
    await page.locator('.lang-toggle select').selectOption('en');
    await expect(title(page)).toHaveValue(demo.project.song.title);
  });
}
