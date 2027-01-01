import { randomUUID } from 'node:crypto';
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, button, studio, enterLive, openAccount, setLocale } from './fixtures';
import type { Attempt } from '../src/lib/cloudApi';

const first = 'a'.repeat(64);
const second = 'b'.repeat(64);
async function setup(page: Page) {
  const api = {
    head: '',
    draft: first,
    version: '',
    saves: [] as Attempt[],
    answers: [] as string[],
    reads: 0,
    down: false,
    conflict: false,
  };
  await page.route('**/account/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.slice('/account/'.length);
    const ok = (json: unknown) => route.fulfill({ json });
    if (path === 'get-session') return ok({ user: { id: 'owner', email: 'artist@example.test' } });
    expect(req.headers()['x-clickcue-account']).toBe('owner');
    if (api.down) return route.abort();
    if (path === 'projects') return ok(req.method() === 'GET' ? [] : { id: 'p' });
    if (path === 'projects/p') return ok({ head: api.head, schema: 1 });
    if (path === 'projects/p/revisions') {
      const body = req.postDataJSON() as Attempt;
      api.saves.push(body);
      if (api.conflict)
        return route.fulfill({ status: 409, json: { code: 'VERSION_CONFLICT', head: api.head } });
      api.head = body.id;
      if (!api.version) api.version = body.id;
      return ok({ head: api.head });
    }
    if (path === 'projects/p/revisions/' + api.head)
      return ok({ schema: 1, content: api.saves[0] });
    if (path === 'projects/p/drafts') {
      api.reads++;
      const id = api.saves[0].song.sections[0].id;
      return ok(
        api.draft
          ? [
              {
                id: api.draft,
                client: 'https://music.example.test/client',
                name: 'Studio Helper',
                createdAt: new Date().toISOString(),
                version: api.version,
                changes: [
                  {
                    action: 'update_section',
                    id,
                    bpm: 96,
                    name: api.draft === first ? 'Intro' : 'Finale',
                  },
                  {
                    action: 'add_cue',
                    section: id,
                    bar: 2,
                    beat: 1,
                    text: 'Ready',
                    language: 'en-US',
                  },
                ],
              },
            ]
          : [],
      );
    }
    if (path.endsWith('/answer')) {
      expect(req.postDataJSON()).toEqual({});
      const digest = path.split('/')[3];
      api.answers.push(digest);
      if (api.draft === digest) api.draft = '';
      return ok({ success: true });
    }
    throw new Error('Unexpected request ' + path);
  });
  await studio(page);
  await openAccount(page);
  await button(page, 'Set up sync').click();
  await button(page, 'Sync this song').click();
  await expect(page.locator('.song-sync').getByText('Synced', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(() => saved(page)).toBe('Verse');
  return api;
}
async function saved(page: Page, change = false) {
  return page.evaluate(async (change) => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const req = indexedDB.open('clickcue', 1);
      req.onsuccess = () => resolve(req.result);
    });
    return new Promise<string | undefined>((resolve) => {
      const tx = db.transaction('kv', change ? 'readwrite' : 'readonly');
      const store = tx.objectStore('kv');
      const read = store.get('current');
      read.onsuccess = () => {
        if (change) {
          const song = read.result;
          song.song.sections[0].name = 'Other tab';
          store.put(song, 'current');
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve(read.result?.song.sections[0].name);
      };
    });
  }, change);
}
async function open(page: Page, id = false, touch = false) {
  if (id) await setLocale(page, 'id');
  const trigger = button(page, id ? 'Tinjau draf asisten' : 'Review assistant drafts');
  if (
    await page
      .locator('.compact-title-btn')
      .isVisible()
      .catch(() => false)
  ) {
    await page.locator('.compact-title-btn').click();
    if (touch) await trigger.tap();
    else await trigger.click();
  } else {
    const actions = button(page, id ? 'Tindakan lagu' : 'Song actions');
    if (touch) {
      await actions.tap();
      await trigger.tap();
    } else {
      await actions.press('Enter');
      await trigger.press('Enter');
    }
  }
  await expect(page.getByText('Studio Helper', { exact: true })).toBeVisible();
  return trigger;
}
const dialog = (page: Page) => page.locator('.draft-dialog');

if (
  process.env.ACCOUNT_API_ORIGIN &&
  process.env.STUDIO_SYNC === 'true' &&
  process.env.STUDIO_MCP === 'true'
) {
  for (const id of [false, true])
    test(
      '@mobile @a11y review without speech and undo one edit ' + (id ? 'id' : 'en'),
      async ({ page }, info) => {
        const touch = !!info.project.use.hasTouch;
        const api = await setup(page);
        const trigger = await open(page, id, touch);
        const review = dialog(page);
        await expect(review).toContainText('music.example.test');
        await expect(review).toContainText(api.version.slice(0, 8));
        await expect(review).toContainText('120 BPM');
        await expect(review).toContainText('96 BPM');
        await expect(review).toContainText('Ready');
        await expect(review).toContainText(id ? 'belum bersuara' : 'without speech');
        expect(await review.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
        await info.attach('draft-review', {
          body: await review.screenshot(),
          contentType: 'image/png',
        });
        const scan = await new AxeBuilder({ page })
          .include('.draft-dialog')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(scan.violations.map((v) => v.id)).toEqual([]);
        expect(api.saves).toHaveLength(1);
        expect(api.answers).toEqual([]);
        expect(await saved(page)).toBe('Verse');
        api.draft = second;
        const accept = button(page, id ? 'Terima draf' : 'Accept draft');
        if (touch) await accept.tap();
        else await accept.press('Enter');
        await expect(review).toContainText(id ? 'Tersimpan di perangkat' : 'Saved on this device');
        await expect.poll(() => api.answers).toEqual([first]);
        expect(api.draft).toBe(second);
        expect(api.saves).toHaveLength(2);
        expect(api.saves[1].song.sections[0].bpm).toBe(96);
        expect(api.saves[1].song.cues).toHaveLength(1);
        await page.keyboard.press('Escape');
        await expect(trigger).toBeFocused();
        await page.keyboard.press('Escape');
        await button(page, id ? 'Urungkan' : 'Undo').click();
        await expect.poll(() => saved(page)).toBe('Verse');
        await expect(page.locator('.cue-block')).toHaveCount(0);
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        await expect.poll(() => api.saves.length).toBe(3);
        expect(api.saves[2].song).toEqual(api.saves[0].song);
        await expect(page.locator('.song-status')).toHaveAttribute('data-sync', 'synced');
      },
    );

  test('reject answers the displayed digest only and never opens during rehearsal', async ({
    page,
  }) => {
    const api = await setup(page);
    await open(page);
    api.draft = second;
    await button(page, 'Reject draft').click();
    await expect(dialog(page)).toContainText('Draft rejected');
    expect(api.answers).toEqual([first]);
    await button(page, 'Refresh drafts').click();
    await expect(dialog(page)).toContainText('Finale');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await enterLive(page);
    await expect(button(page, 'Song actions')).toHaveCount(0);
    await openAccount(page);
    await expect(button(page, 'Review assistant drafts')).toHaveCount(0);
    expect(api.reads).toBe(2);
    expect(api.saves).toHaveLength(1);
  });

  test('another tab saving to IndexedDB prevents replacement', async ({ page }) => {
    const api = await setup(page);
    await open(page);
    const other = await page.context().newPage();
    await other.goto('/');
    await saved(other, true);
    await other.close();
    await button(page, 'Accept draft').click();
    await expect(dialog(page)).toContainText('Nothing was applied');
    expect(await saved(page)).toBe('Other tab');
    expect(api.answers).toEqual([]);
    expect(api.saves).toHaveLength(1);
  });

  test('recheck head on accept and explain stale and unsent versions', async ({ page }) => {
    const api = await setup(page);
    await open(page);
    api.head = randomUUID();
    await button(page, 'Accept draft').click();
    await expect(dialog(page)).toContainText('Nothing was applied');
    await button(page, 'Refresh drafts').click();
    await expect(dialog(page)).toContainText('older version');
    api.version = api.head;
    await button(page, 'Refresh drafts').click();
    await expect(dialog(page)).toContainText('Load the newer');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.getByLabel('Song title').fill('Editing');
    await open(page);
    await expect(dialog(page)).toContainText('waiting to sync');
    await expect(button(page, 'Accept draft')).toHaveCount(0);
    expect(api.answers).toEqual([]);
  });

  for (const conflict of [false, true])
    test(
      'offline acceptance survives reload and reconnect ' +
        (conflict ? 'with conflict' : 'without conflict'),
      async ({ page }) => {
        const api = await setup(page);
        await open(page);
        api.down = true;
        await button(page, 'Accept draft').click();
        await expect(dialog(page)).toContainText('Saved on this device');
        expect(await saved(page)).toBe('Intro');
        expect(api.answers).toEqual([]);
        await expect
          .poll(() =>
            page.evaluate(async () => {
              const db = await new Promise<IDBDatabase>((resolve) => {
                const r = indexedDB.open('clickcue-sync');
                r.onsuccess = () => resolve(r.result);
              });
              return new Promise<boolean>((resolve) => {
                const read = db.transaction('songs').objectStore('songs').getAll();
                read.onsuccess = () => {
                  db.close();
                  resolve(read.result.some((row) => row.attempt));
                };
              });
            }),
          )
          .toBe(true);
        api.conflict = conflict;
        if (conflict) api.head = randomUUID();
        api.down = false;
        await page.reload();
        await expect.poll(() => api.answers).toEqual([first]);
        expect(api.saves[1].parent).toBe(api.version);
        expect(api.saves[1].song.sections[0].name).toBe('Intro');
        await openAccount(page);
        await expect(page.locator('.song-sync')).toContainText(
          conflict ? 'Sync is paused' : 'Synced',
        );
        expect(await saved(page)).toBe('Intro');
      },
    );
}
