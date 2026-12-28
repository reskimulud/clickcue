import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { buildSync } from 'esbuild';
import { button, demo, drums, expect, pick, pulse, test } from '../../web/e2e/fixtures';
import { cloudSongs, localData, openSavedDemo, signIn, signOut } from './helpers';
import type { SyncPage } from './syncPage';

const engine = buildSync({
  entryPoints: [path.resolve(__dirname, 'syncPage.ts')],
  bundle: true,
  write: false,
}).outputFiles[0].text;

// Tests share one server, also when one is repeated.
const newAccount = () => `citra-${randomUUID().slice(0, 8)}`;
const title = (page: Page) => page.getByLabel('Song title');

/** Adds the engine to the open Studio page. Repeat after every navigation. */
async function connect(page: Page) {
  await page.addScriptTag({ content: engine });
  await page.evaluate(async () => {
    const start = (window as unknown as { startSync: () => Promise<SyncPage> }).startSync;
    Object.assign(window, { sync: await start() });
  });
}

function sync<K extends keyof SyncPage>(page: Page, name: K, ...args: Parameters<SyncPage[K]>) {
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
async function replaceSong<K extends 'open' | 'resolve'>(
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

async function rename(page: Page, name: string) {
  await title(page).fill(name);
  await expect.poll(() => localData(page)).toContain(name);
}

/** A second browser profile with its own cookies and storage. */
async function secondDevice(browser: Browser, baseURL: string) {
  const page = await (await browser.newContext()).newPage();
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
  );
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showOpenFilePicker'));
  await page.goto('/studio');
  await expect(title(page)).toHaveValue('New Song');
  return page;
}

function names(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(names);
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([name, item]) =>
    // The keys of `clips` are audio keys, not field names.
    name === 'clips' ? [name] : [name, ...names(item)],
  );
}

test('two devices edit the same song offline and both versions survive', async ({
  page: laptop,
  browser,
  baseURL,
}) => {
  const tablet = await secondDevice(browser, baseURL!);
  const sent: Record<string, unknown>[] = [];
  for (const page of [laptop, tablet])
    page.on('request', (request) => {
      if (request.url().includes('/account/projects') && request.postData())
        sent.push(request.postDataJSON() as Record<string, unknown>);
    });

  const account = newAccount();
  await openSavedDemo(laptop);
  await laptop.locator('.ref-lane .lane-empty-btn').click();
  await pick(laptop, 'Connect file', drums);
  await expect(laptop.locator('.waveform-canvas')).toBeVisible();
  await signIn(laptop, account);
  await connect(laptop);
  expect(sent).toEqual([]);
  expect(await sync(laptop, 'enable')).toBe('synced');

  // The tablet receives the song and its speech, but needs the recording itself.
  await signIn(tablet, account);
  await replaceSong(tablet, 'open', demo.project.song.title);
  await expect(title(tablet)).toHaveValue(demo.project.song.title);
  await expect(tablet.locator('.cue-block')).toHaveCount(2);
  await tablet.locator('.ref-lane .lane-empty-btn').click();
  await pick(tablet, 'Connect file', pulse(1));
  await expect(tablet.locator('.notice')).toContainText('does not match');
  const renamed = { name: 'renamed.wav', mimeType: 'audio/wav', buffer: readFileSync(drums) };
  await pick(tablet, 'Connect file', renamed);
  await expect(tablet.locator('.waveform-canvas')).toBeVisible();
  expect(await sync(tablet, 'run')).toBe('synced');

  await laptop.context().setOffline(true);
  await tablet.context().setOffline(true);
  await rename(laptop, 'Laptop edit');
  await rename(tablet, 'Tablet edit');
  expect(await sync(laptop, 'run')).toBe('waiting');
  expect(await sync(tablet, 'run')).toBe('waiting');
  await tablet.locator('.cue-block').first().click();
  await button(tablet, 'Play cue').click();
  await expect(button(tablet, 'Playing…')).toBeVisible();

  await laptop.context().setOffline(false);
  await tablet.context().setOffline(false);
  expect(await sync(laptop, 'run')).toBe('synced');
  expect(await sync(tablet, 'run')).toBe('conflict');
  await expect(title(tablet)).toHaveValue('Tablet edit');

  await replaceSong(tablet, 'resolve', 'both');
  await expect(title(tablet)).toHaveValue('Tablet edit (2)');
  expect(await sync(tablet, 'run')).toBe('synced');
  await replaceSong(tablet, 'open', 'Laptop edit');
  await expect(title(tablet)).toHaveValue('Laptop edit');
  await expect(tablet.locator('.cue-block')).toHaveCount(2);

  // Everything both devices sent: named fields and the two spoken cues.
  expect([...new Set(names(sent))].sort()).toEqual([
    ...['audioKey', 'bar', 'bars', 'base64', 'beat', 'beatUnit', 'beatsPerBar', 'bpm'],
    ...['clickGain', 'clips', 'cueGain', 'cues', 'gain', 'id', 'languageCode', 'localId'],
    ...['name', 'offset', 'pan', 'parent', 'references', 'schema', 'sectionId', 'sections'],
    ...['sha256', 'size', 'song', 'speakingRate', 'subdivision', 'text', 'title', 'voice'],
  ]);
  const speech = Object.values(demo.audio).map(({ base64 }) => base64);
  const uploaded = sent.flatMap(({ base64 }) => (base64 ? [base64] : []));
  expect([...new Set(uploaded)].sort()).toEqual(speech.sort());
  await tablet.context().close();
});

test('turning sync off or deleting the cloud copy leaves local data alone', async ({ page }) => {
  await openSavedDemo(page);
  await signIn(page, newAccount());
  await connect(page);
  const before = await localData(page);
  expect(await sync(page, 'enable')).toBe('synced');
  expect(await cloudSongs(page)).toHaveLength(1);

  await sync(page, 'stop');
  expect(await cloudSongs(page)).toHaveLength(1);
  expect(await localData(page)).toBe(before);
  expect(await sync(page, 'enable')).toBe('synced');
  await sync(page, 'removeFromCloud');
  expect(await cloudSongs(page)).toEqual([]);

  await signOut(page);
  await page.reload();
  await expect(title(page)).toHaveValue(demo.project.song.title);
  await expect(page.locator('.cue-block')).toHaveCount(2);
  expect(await localData(page)).toBe(before);
  // An older Studio can only open the version of this database that it knows.
  const databases = await page.evaluate(() => indexedDB.databases());
  expect(databases.find(({ name }) => name === 'clickcue')?.version).toBe(1);
});
