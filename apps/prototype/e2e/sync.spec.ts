import { readFileSync } from 'node:fs';
import { button, demo, drums, expect, pick, pulse, test } from '../../web/e2e/fixtures';
import { cloudSongs, localData, newAccount, openSavedDemo, signIn, signOut } from './helpers';
import { connect, reload, rename, secondDevice, sync, title } from './devices';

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
  await connect(tablet);
  await sync(tablet, 'open', demo.project.song.title);
  await reload(tablet);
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

  await sync(tablet, 'resolve', 'both');
  await reload(tablet);
  await expect(title(tablet)).toHaveValue('Tablet edit (2)');
  expect(await sync(tablet, 'run')).toBe('synced');
  await sync(tablet, 'open', 'Laptop edit');
  await reload(tablet);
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
