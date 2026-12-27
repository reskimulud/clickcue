import type { Browser, Page } from '@playwright/test';
import { expect } from '../../web/e2e/fixtures';
import { bundle } from './bundle';
import { localData } from './helpers';
import type { SyncPage } from './syncPage';

const [engine] = bundle('syncPage.ts');

export const title = (page: Page) => page.getByLabel('Song title');

/** Adds the engine to the open Studio page. Repeat after every navigation. */
export async function connect(page: Page) {
  await page.addScriptTag({ content: engine });
  await page.evaluate(async () => {
    const start = (window as unknown as { startSync: () => Promise<SyncPage> }).startSync;
    Object.assign(window, { sync: await start() });
  });
}

export function sync<K extends keyof SyncPage>(
  page: Page,
  name: K,
  ...args: Parameters<SyncPage[K]>
) {
  return page.evaluate(
    ([method, values]) => {
      const api = (window as unknown as { sync: Record<string, (...v: unknown[]) => unknown> })
        .sync;
      return api[method](...values);
    },
    [name as string, args as unknown[]] as const,
  );
}

/**
 * Lets the engine replace the saved song, as Studio's own `loadProject` would.
 * Studio is closed meanwhile, because its delayed autosave would undo that.
 */
export async function replaceSong<K extends 'open' | 'resolve'>(
  page: Page,
  name: K,
  ...args: Parameters<SyncPage[K]>
) {
  await page.goto('/');
  await connect(page);
  await sync(page, name, ...args);
  await page.goto('/studio');
  await connect(page);
}

export async function rename(page: Page, name: string) {
  await title(page).fill(name);
  await expect.poll(() => localData(page)).toContain(name);
}

/** A second browser profile with its own cookies and storage. */
export async function secondDevice(browser: Browser, baseURL: string) {
  const page = await (await browser.newContext()).newPage();
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
  );
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showOpenFilePicker'));
  await page.goto('/studio');
  await expect(title(page)).toHaveValue('New Song');
  return page;
}
