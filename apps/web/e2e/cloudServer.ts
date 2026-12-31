import { createHash, randomBytes } from 'node:crypto';
import type { Page } from '@playwright/test';
import type { Attempt, History } from '../src/lib/cloudApi';
import { demo, expect, button, openDemo, openAccount } from './fixtures';

export function server() {
  const projects = new Map<string, History>();
  const versions = new Map<string, Attempt>();
  const clips = new Map<string, string>();
  const offline = new Set<Page>();
  const shares = new Map<
    string,
    { id: string; project: string; revision: string; createdAt: string; expiresAt: string }
  >();
  const downloads: string[] = [];
  function activeLink(code: string) {
    const entry = shares.get(code);
    return entry && Date.parse(entry.expiresAt) > Date.now() ? entry : undefined;
  }
  async function connect(page: Page) {
    await page.route('**/account/**', async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
      if (path === '/account/get-session')
        return json({ user: { id: 'ani', email: 'ani@example.test' } });
      if (path.startsWith('/account/shared')) {
        const code = req.headers()['x-clickcue-share'];
        const entry = activeLink(code);
        if (!entry) return json({ code: 'SHARE_NOT_FOUND' }, 404);
        const content = versions.get(entry.revision)!;
        if (path === '/account/shared')
          return json({ schema: 1, content, expiresAt: entry.expiresAt });
        const hash = path.split('/').at(-1)!;
        if (!Object.values(content.clips).includes(hash))
          return json({ code: 'SHARE_NOT_FOUND' }, 404);
        downloads.push(hash);
        return json({ base64: clips.get(entry.project + hash) });
      }
      if (req.headers()['x-clickcue-account'] !== 'ani')
        return json({ code: 'ACCOUNT_CHANGED' }, 409);
      if (offline.has(page)) return route.fulfill({ status: 503 });
      const [, , , id, action, key] = path.split('/');
      if (!id) {
        if (req.method() === 'GET') return json([...projects.values()]);
        const { localId } = req.postDataJSON();
        if (!projects.has(localId))
          projects.set(localId, {
            id: localId,
            localId,
            head: '',
            title: '',
            updatedAt: '',
            schema: 1,
            revisions: [],
          });
        return json(projects.get(localId));
      }
      const project = projects.get(id);
      if (!project) return json({ code: 'PROJECT_NOT_FOUND' }, 404);
      if (!action) return json(project);
      if (action === 'delete') {
        projects.delete(id);
        return json({ success: true });
      }
      if (action === 'shares') {
        if (req.method() === 'GET')
          return json([...shares.values()].filter((row) => row.project === id).reverse());
        if (key) {
          for (const [code, row] of shares)
            if (row.id === key && row.project === id) shares.delete(code);
          return json({ success: true });
        }
        const { revision, days } = req.postDataJSON();
        const code = randomBytes(24).toString('base64url');
        const row = {
          id: createHash('sha256').update(code).digest('hex'),
          project: id,
          revision,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + days * 86400000).toISOString(),
        };
        shares.set(code, row);
        return json({ ...row, code });
      }
      if (action === 'clips') {
        if (key) {
          downloads.push(key);
          return json({ base64: clips.get(id + key) });
        }
        const { base64 } = req.postDataJSON();
        const hash = createHash('sha256').update(Buffer.from(base64, 'base64')).digest('hex');
        clips.set(id + hash, base64);
        return json({ hash });
      }
      if (key) return json({ schema: 1, createdAt: project.updatedAt, content: versions.get(key) });
      const body: Attempt = req.postDataJSON();
      const missing = Object.values(body.clips).filter((hash) => !clips.has(id + hash));
      if (missing.length) return json({ code: 'MISSING_CLIPS', missing }, 422);
      const conflict = body.parent !== project.head;
      const createdAt = new Date(Date.UTC(2026, 11, 1, 12, versions.size)).toISOString();
      versions.set(body.id, body);
      project.revisions.unshift({ id: body.id, createdAt, conflict });
      if (conflict) return json({ code: 'VERSION_CONFLICT', head: project.head }, 409);
      Object.assign(project, { title: body.song.title, head: body.id, updatedAt: createdAt });
      return json({ head: body.id });
    });
  }
  return { connect, projects, versions, offline, downloads, shares };
}

export const title = (page: Page) => page.getByLabel('Song title');
export const wake = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
export async function enable(page: Page, cloud: ReturnType<typeof server>) {
  await cloud.connect(page);
  await openDemo(page);
  await openAccount(page);
  await button(page, 'Set up sync').click();
  await button(page, 'Sync this song').click();
  await expect(page.locator('.song-sync').getByText('Synced', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.account-page')).toHaveCount(0);
  await expect(page.locator('.song-status')).toHaveAttribute('data-sync', 'synced');
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<string | undefined>((resolve) => {
            const open = indexedDB.open('clickcue');
            open.onsuccess = () => {
              const db = open.result;
              if (!db.objectStoreNames.contains('kv')) return resolve(undefined);
              const current = db.transaction('kv').objectStore('kv').get('current');
              current.onsuccess = () => {
                resolve(current.result?.song.title);
                db.close();
              };
            };
          }),
      ),
    )
    .toBe(demo.project.song.title);
}
