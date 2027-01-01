import type { Page, Request } from '@playwright/test';
import { button, demo, expect, test } from '../../web/e2e/fixtures';
import { Assistant } from '../tests/assistant';
import { connect, rename, sync, title } from './devices';
import {
  accessible,
  chooseAccount,
  localData,
  newAccount,
  openSavedDemo,
  signIn,
  signOut,
} from './helpers';

type View = {
  version: string;
  sections: { id: string; name: string }[];
  cues: { id: string; section: string; text: string }[];
};

const song = demo.project.song.title;
const callback = 'https://assistant.example.com/callback';
const newAssistant = (baseURL: string) =>
  new Assistant((request) => fetch(request), undefined, undefined, baseURL);
const draft = (page: Page) => page.getByRole('region', { name: /^(From|Dari) Assistant/ });

/** Sends the musician to the connect page, where the assistant wants them. */
async function ask(page: Page, app: Assistant) {
  await page.route(`${callback}?**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Assistant</title>' }),
  );
  await page.goto((await app.start()).href);
  await expect(page).toHaveURL(/\/assistant\/connect\?/);
}

/** A synced demo, and an assistant that may read it and send drafts. */
async function connected(page: Page, baseURL: string) {
  await openSavedDemo(page);
  await signIn(page, newAccount());
  await connect(page);
  expect(await sync(page, 'enable')).toBe('synced');
  const app = newAssistant(baseURL);
  await ask(page, app);
  await page.getByLabel(song).check();
  await expect(page.getByLabel(/generate speech/)).toBeDisabled();
  await page.getByLabel('Also let it send drafts').check();
  await page.getByLabel(/generate speech/).check();
  await button(page, 'Allow').click();
  await page.waitForURL(`${callback}?**`);
  await app.finish(page.url());
  const { songs } = await app.call('list_songs');
  const [{ id }] = songs as { id: string }[];
  const read = async () => (await app.call('read_song', { song: id })) as unknown as View;
  const stored = async () => {
    const response = await page.request.get('/test/stored');
    expect(response.status()).toBe(200);
    const rows = (await response.json()) as { id: string }[][];
    // Each test account has exactly one song, even when other workers sync theirs.
    expect(rows[0].map((project) => project.id)).toEqual([id]);
    return rows;
  };
  return { app, id, read, stored };
}

test('a musician looks at a draft, accepts it and takes it back', async ({ page, baseURL }) => {
  const { app, id, read, stored } = await connected(page, baseURL!);
  const { sections, cues } = await read();
  const changes = [
    { action: 'update_section', id: sections[0].id, bpm: 96, name: 'Intro A' },
    { action: 'update_cue', id: cues[0].id, text: 'Everybody ready' },
    { action: 'add_section', id: 'outro', after: null, name: 'Count-in', bpm: 96, bars: 2 },
    { action: 'add_cue', section: 'outro', bar: 1, beat: 1, text: 'Count', language: 'en-US' },
  ].map((change) =>
    change.action === 'add_section'
      ? { ...change, beatsPerBar: 4, beatUnit: 4, subdivision: 1 }
      : change,
  );
  // One of the two new texts gets its speech, so the assistant knows where it ends.
  const lines = [{ text: 'Count', language: 'en-US' }];
  const { charactersLeft } = await app.call('generate_speech', { song: id, lines });
  expect(charactersLeft).toBe(4_995);
  const proposal = await app.propose(id, changes);
  expect(proposal.status).toBe('waiting');
  expect(proposal.cues).toContainEqual(
    expect.objectContaining({ id: 'change-3', seconds: 0.6, ends: expect.anything() as object }),
  );

  await page.goto('/');
  const [service, device] = [await stored(), await localData(page)];
  const requests: Request[] = [];
  page.on('request', (request) => requests.push(request));
  await page.goto('/assistant/review');
  await expect(draft(page)).toContainText('BPM: 120 → 96');
  await expect(draft(page)).toContainText('Everybody ready');
  await expect(draft(page)).toContainText('Changed cues with new speech: 1.');
  await expect(draft(page)).toContainText('Changed cues without speech: 1 (up to 15 characters)');
  // Looking sends no write and no speech request, and stores nothing.
  const allowedOrigins = [new URL(baseURL!).origin, 'https://fonts.googleapis.com'];
  expect(requests.length).toBeGreaterThan(0);
  for (const request of requests) {
    expect(request.method()).toBe('GET');
    expect(allowedOrigins).toContain(new URL(request.url()).origin);
  }
  expect(await stored()).toEqual(service);
  expect(await localData(page)).toBe(device);

  await button(page, 'Accept draft').click();
  await expect(page.getByRole('status')).toHaveText(/is a new version now/);
  expect((await read()).sections.map(({ name }) => name).slice(0, 2)).toEqual([
    'Count-in',
    'Intro A',
  ]);
  await button(page, 'Undo').click();
  await expect(page.getByRole('status')).toHaveText(/back to how it was/);
  expect({ ...(await read()), version: '' }).toEqual({
    ...(await read()),
    sections,
    cues,
    version: '',
  });
  const songOf = (data: string) =>
    JSON.stringify((JSON.parse(data) as [{ name: string }[]])[0].find(({ name }) => name === 'kv'));
  expect(songOf(await localData(page))).toBe(songOf(device));
  await expect(page.getByText('No drafts are waiting')).toBeVisible();

  // Accepted for good, the song opens in Studio and plays without a network.
  expect((await app.propose(id, changes)).status).toBe('waiting');
  await page.reload();
  await button(page, 'Accept draft').click();
  await expect(button(page, 'Undo')).toBeVisible();
  // The new version in the cloud has the recording too.
  const accepted = (await read()).cues.find(({ text }) => text === 'Count');
  expect(accepted).toMatchObject({ seconds: 0.6 });
  await page.getByRole('link', { name: 'Open Studio' }).click();
  await expect(title(page)).toHaveValue(song);
  await expect(page.locator('.cue-block')).toHaveCount(3);
  await connect(page);
  expect(await sync(page, 'run')).toBe('synced');
  await page.context().setOffline(true);
  for (const text of ['Count', cues[1].text]) {
    await page.locator('.cue-block').filter({ hasText: text }).click();
    await button(page, 'Play cue').click();
    await expect(button(page, 'Playing…')).toBeVisible();
    await expect(button(page, 'Play cue')).toBeVisible();
  }
  await page.context().setOffline(false);
});

test('rejected, late and disconnected assistants change nothing', async ({ page, baseURL }) => {
  const { app, id, read, stored } = await connected(page, baseURL!);
  const { sections } = await read();
  const faster = (bpm: number) => [{ action: 'update_section', id: sections[0].id, bpm }];
  await page.goto('/');
  const device = await localData(page);
  const songs = async () => (await stored()).slice(0, 3);
  const before = await songs();

  await app.propose(id, faster(150));
  await page.goto('/assistant/review');
  await button(page, 'Reject').click();
  await expect(page.getByRole('status')).toHaveText(/The song has not changed/);
  await expect(draft(page)).toHaveCount(0);
  expect(await localData(page)).toBe(device);
  expect(await songs()).toEqual(before);
  expect((await app.propose(id, faster(150))).status).toBe('answered');

  // An edit after the assistant read the song makes its draft outdated.
  await app.propose(id, faster(151));
  await page.goto('/studio');
  await rename(page, 'Edited since');
  await page.goto('/assistant/review');
  await expect(draft(page)).toContainText('no longer fits');
  await expect(button(page, 'Accept draft')).toHaveCount(0);
  await button(page, 'Remove').click();
  await expect(draft(page)).toHaveCount(0);

  await page.goto('/assistant/connections');
  await expect(page.getByRole('listitem')).toContainText(song);
  await page.getByRole('button', { name: /^Disconnect/ }).click();
  await expect(page.getByText('No assistant is connected.')).toBeVisible();
  await expect(app.call('read_song', { song: id })).rejects.toThrow();
  expect(app.statuses.at(-1)).toBe(403);
});

test('connecting asks for an account first and can be refused', async ({ page, baseURL }) => {
  const app = newAssistant(baseURL!);
  await ask(page, app);
  await expect(page.getByText('assistant.example.com', { exact: true })).toBeVisible();
  await chooseAccount(page, newAccount());
  await button(page, 'Sign in with Google').click();
  await expect(page.getByText('You have no synced songs.')).toBeVisible();
  await expect(button(page, 'Allow')).toHaveCount(0);
  await button(page, 'Cancel').click();
  await page.waitForURL(`${callback}?**`);
  expect(new URL(page.url()).searchParams.get('error')).toBe('access_denied');
  await expect(app.finish(page.url())).rejects.toThrow();

  const response = await page.goto('/assistant/connect?client_id=x');
  expect(response!.headers()['content-security-policy']).toBe("frame-ancestors 'none'");
  await expect(page.getByRole('alert')).toContainText('no longer valid');
  await signOut(page);
  await page.goto('/assistant/review');
  await expect(page.getByRole('alert')).toContainText('Sign in again');
});

test('the screens work by keyboard, on a phone and in Indonesian', async ({ page, baseURL }) => {
  const { app, id, read } = await connected(page, baseURL!);
  const { sections, cues } = await read();
  await app.propose(id, [
    { action: 'move_section', id: sections[1].id, after: null },
    { action: 'update_cue', id: cues[0].id, language: 'id-ID', text: 'Semua siap' },
    { action: 'remove_cue', id: cues[1].id },
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth);
  async function check() {
    for (const language of ['en', 'id']) {
      await page.getByLabel(/^(Language|Bahasa)$/).selectOption(language);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      expect(await overflow()).toBeLessThanOrEqual(390);
      await accessible(page, '.shared-page');
    }
  }
  await page.goto('/assistant/connections');
  await expect(page.getByRole('listitem')).toBeVisible();
  await check();
  await expect(page.getByText('Bisa mengirim draf untuk kamu tinjau.')).toBeVisible();
  await expect(page.getByText('Bisa membuat suara: 0 dari 5.000 karakter')).toBeVisible();

  await ask(page, app);
  await check();
  await button(page, 'Izinkan').press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Pilih minimal satu lagu.');
  await page.getByLabel(song).press('Space');
  await expect(page.getByLabel(song)).toBeChecked();

  await page.context().setOffline(true);
  await button(page, 'Izinkan').press('Enter');
  await expect(page.getByRole('alert')).toContainText('Periksa koneksimu');
  await page.context().setOffline(false);

  await page.goto('/assistant/review');
  await expect(draft(page)).toContainText('Dipindah');
  await expect(draft(page)).toContainText('Indonesia');
  await check();
  await button(page, 'Terima draf').press('Enter');
  await expect(page.getByRole('status')).toHaveText(/versi baru/);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});
