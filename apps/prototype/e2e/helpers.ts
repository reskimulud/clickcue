import { randomUUID } from 'node:crypto';
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { demo, expect, openDemo } from '../../web/e2e/fixtures';

type Session = { user: { id: string; email: string } } | null;

// Tests share one server, also when one is repeated.
export const newAccount = () => `citra-${randomUUID().slice(0, 8)}`;

// Stand in for the account chooser. The rest of the redirect is real.
export const chooseAccount = (page: Page, identity: string) =>
  page.route('https://accounts.google.com/**', (route) => {
    const query = new URL(route.request().url()).searchParams;
    const callback = `${query.get('redirect_uri')}?code=${identity}&state=${query.get('state')}`;
    return route.fulfill({ status: 302, headers: { location: callback } });
  });

export async function signIn(page: Page, identity: string) {
  await chooseAccount(page, identity);
  await page.evaluate(async () => {
    const response = await fetch('/account/sign-in/social', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', callbackURL: '/studio' }),
    });
    const { url } = (await response.json()) as { url: string };
    window.location.assign(url);
  });
  await expect.poll(() => email(page)).toBe(`${identity}@example.test`);
  await expect(page).toHaveURL('/studio');
  await page.unroute('https://accounts.google.com/**');
}

async function session(page: Page): Promise<Session> {
  // The page can navigate while this runs.
  return page
    .evaluate(async () => (await fetch('/account/get-session')).json() as Promise<Session>)
    .catch(() => null);
}

export async function email(page: Page) {
  return (await session(page))?.user.email;
}

/** The songs that the signed-in account keeps in the cloud. */
export async function cloudSongs(page: Page) {
  const account = (await session(page))!.user.id;
  return page.evaluate(async (id) => {
    const headers = { 'X-ClickCue-Account': id };
    return (await fetch('/account/projects', { headers })).json() as Promise<unknown>;
  }, account);
}

export async function signOut(page: Page) {
  await page.evaluate(() =>
    fetch('/account/sign-out', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }),
  );
  expect(await email(page)).toBeUndefined();
}

/** Everything Studio keeps on this device. Autosave alone refreshes `updatedAt`. */
export async function localData(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('clickcue');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const stores = await Promise.all(
      [...db.objectStoreNames].map(async (name) => {
        const store = db.transaction(name).objectStore(name);
        const read = <T>(request: IDBRequest<T>) =>
          new Promise<T>((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
        const [keys, values] = await Promise.all([read(store.getAllKeys()), read(store.getAll())]);
        return { name, keys, values };
      }),
    );
    db.close();
    return JSON.stringify([stores, { ...localStorage }], (key, value: unknown) =>
      key === 'updatedAt' ? undefined : value,
    );
  });
}

// Signing in leaves the page. Studio saves 400 ms after the last change, so a
// redirect before that would lose it.
export async function openSavedDemo(page: Page) {
  await openDemo(page);
  await expect.poll(() => localData(page)).toContain(demo.project.id);
}

export async function accessible(page: Page, scope: string) {
  const { violations } = await new AxeBuilder({ page })
    .include(scope)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
}
