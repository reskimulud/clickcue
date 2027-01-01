import { readFile } from 'node:fs/promises';
import { parseMcue } from '../src/lib/mcue';
import {
  fileAction,
  button,
  demo,
  expect,
  openDemo,
  test,
  openAccount,
  setTitle,
  expectTitle,
  ensureInspector,
} from './fixtures';

// Run against both production builds. Simulate rollback on the server while
// the browser still has a cloud-capable bundle and a local format-1 project.
test('@mobile rollback keeps playback and export local when account access returns', async ({
  page,
  context,
}) => {
  const enabled = !!process.env.ACCOUNT_API_ORIGIN && process.env.STUDIO_SYNC === 'true';
  let restored = false;
  let sessions = 0;
  const unexpected: string[] = [];
  await page.route('**/account/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/account/get-session' && request.method() === 'GET') {
      sessions++;
      return restored
        ? route.fulfill({ json: { user: { id: 'owner', email: 'owner@example.test' } } })
        : route.fulfill({ status: 404 });
    }
    if (enabled && restored && path === '/account/projects' && request.method() === 'GET')
      return route.fulfill({ json: [] });
    unexpected.push(request.method() + ' ' + path);
    return route.abort();
  });
  await openDemo(page);
  if (enabled) await expect.poll(() => sessions).toBeGreaterThan(0);
  else await expect(button(page, 'Account')).toHaveCount(0);
  await context.setOffline(true);
  await setTitle(page, 'Kept offline');
  await page.locator('.cue-block').first().click();
  await ensureInspector(page);
  await button(page, 'Play cue').click();
  await expect(button(page, 'Playing…')).toBeVisible();
  await expect(button(page, 'Play cue')).toBeEnabled();
  const download = page.waitForEvent('download');
  await fileAction(page, 'Save .mcue');
  const exported = parseMcue(await readFile(await (await download).path()));
  expect(exported.project.format).toBe(1);
  expect(exported.project.song.title).toBe('Kept offline');
  expect(exported.audio).toEqual(demo.audio);

  restored = true;
  await context.setOffline(false);
  await page.reload();
  await expectTitle(page, 'Kept offline');
  await expect(page.locator('.cue-block')).toHaveCount(2);
  if (enabled) {
    await openAccount(page);
    await expect(button(page, 'Set up sync')).toBeVisible();
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.keyboard.press('Escape');
  } else expect(sessions).toBe(0);
  await page.locator('.cue-block').first().click();
  await ensureInspector(page);
  await expect(button(page, 'Play cue')).toBeEnabled();
  expect(unexpected).toEqual([]);
});
