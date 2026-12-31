import { enable, server } from './cloudServer';
import {
  accounts,
  addTracks,
  button,
  enterLive,
  expect,
  openAccount,
  openDemo,
  studio,
  test,
  setTitle,
  ensureInspector,
  openTools,
  closeTools,
} from './fixtures';

const sync = process.env.STUDIO_SYNC === 'true';
const mcp = sync && process.env.STUDIO_MCP === 'true';
const destinations = [...(sync ? ['Library'] : []), ...(mcp ? ['Assistants'] : []), 'Settings'];

if (process.env.ACCOUNT_API_ORIGIN) {
  test('@mobile shortcuts respect capabilities and preserve the entire editor session', async ({
    page,
  }, info) => {
    const api = await accounts(page);
    api.user = 'ani';
    let reads = 0;
    await page.route('**/account/assistants', (route) => {
      reads++;
      return route.fulfill({ json: [] });
    });
    await openDemo(page);
    await addTracks(page, 1);
    await setTitle(page, 'Rehearsal edit');
    const title = page.getByLabel('Song title');
    if (await page.locator('[data-panel-action="tools"]').count()) await openTools(page);
    const zoom = page.getByLabel('Timeline zoom');
    await zoom.press('End');
    if (await page.locator('.tools-panel').count()) await closeTools(page);
    const mute = page.locator('.track-head-click .mute-btn');
    await mute.click();
    await page.locator('.arrange-ruler').click({ position: { x: 95, y: 10 } });
    const clock = page.locator('.transport-time');
    const time = await clock.innerText();
    await page.locator('.cue-block').first().click();
    await ensureInspector(page);
    const text = page.getByLabel(/Cue text/);
    const selected = await text.inputValue();
    const avatar = button(page, 'Account');
    await avatar.press('Enter');
    const menu = page.getByRole('dialog');
    await expect(menu.getByRole('button')).toHaveText([...destinations, 'Sign out']);
    await page.keyboard.press('End');
    await expect(button(page, 'Sign out')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(button(page, destinations[0])).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(avatar).toBeFocused();
    await openAccount(page, destinations[0]);
    const nav = page.getByRole('navigation', { name: 'Account' });
    for (const name of destinations) {
      const tab = nav.getByRole('button', { name, exact: true });
      if (info.project.use.hasTouch) await tab.tap();
      else await tab.press('Enter');
      await expect(tab).toHaveAttribute('aria-current', 'page');
      if (name === 'Assistants')
        await expect(page.getByText('No connected assistants.')).toBeVisible();
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Delete');
    }
    await button(page, 'Switch account').click();
    await page.keyboard.press('Escape');
    await expect(button(page, 'Switch account')).toBeFocused();
    await button(page, 'Delete account').click();
    const confirm = button(page, 'Permanently delete account');
    for (const width of [320, 390, 768, 1366, 1920]) {
      await page.setViewportSize({ width, height: 768 });
      await expect(confirm).toBeEnabled();
      await expect(button(page, 'Cancel')).toBeFocused();
      expect(
        await menu.evaluate((el) =>
          Array.from(el.querySelectorAll('nav,header,fieldset,section')).every(
            (e) => e.scrollWidth <= e.clientWidth,
          ),
        ),
      ).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(button(page, 'Delete account')).toBeFocused();
    await button(page, 'Back to Studio').click();
    await expect(avatar).toBeFocused();
    await expect(title).toHaveValue('Rehearsal edit');
    await expect(text).toHaveValue(selected);
    await expect(zoom).toHaveValue('160');
    await expect(mute).toHaveAttribute('aria-pressed', 'true');
    await expect(clock).toHaveText(time);
    await expect(page.locator('.ref-block canvas')).toHaveCount(1);
    await button(page, 'Undo').click();
    await expect(title).not.toHaveValue('Rehearsal edit');
    await button(page, 'Redo').click();
    await expect(title).toHaveValue('Rehearsal edit');
    await enterLive(page);
    await openAccount(page, 'Settings');
    await page.keyboard.press('Escape');
    await expect(button(page, 'Start')).toBeVisible();
    expect(reads).toBe(mcp ? 1 : 0);
    expect(api.posts).toEqual([]);
  });

  test('session checks hide stale identity and distinguish a failed callback', async ({ page }) => {
    const api = await accounts(page);
    await page.goto('/studio?account=error');
    await expect(page.getByText(/Google sign-in failed/)).toBeVisible();
    await expect(button(page, 'Continue with Google')).toBeDisabled();
    await button(page, 'Back to Studio').click();
    api.user = 'ani';
    await page.reload();
    await expect(button(page, 'Account')).toHaveAttribute('data-active', 'true');
    let release!: () => void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/account/get-session', async (route) => {
      await wait;
      await route.fallback();
    });
    await button(page, 'Account').click();
    const menu = page.getByRole('dialog');
    await expect(menu.getByRole('status')).toHaveText('Checking your session…');
    await expect(menu.getByText('ani@example.test')).toHaveCount(0);
    await expect(menu.getByRole('button')).toHaveCount(0);
    api.user = 'budi';
    release();
    await expect(menu.getByText('budi@example.test')).toBeVisible();
    await button(page, 'Sign out').click();
    await expect(page.getByText('You’re signed out')).toBeVisible();
    expect(api.owners).toEqual(['budi']);
  });

  if (mcp)
    test('@mobile assistant retry, long identity and owner change across resize', async ({
      page,
    }) => {
      const api = await accounts(page);
      api.user = 'synthetic-musician-with-a-long-address-for-layout-checks';
      const host = 'studio-arranger-for-a-very-long-rehearsal-name.example.test';
      const owners: string[] = [];
      await page.route('**/account/assistants', (route) => {
        owners.push(route.request().headers()['x-clickcue-account']);
        if (owners.length === 1) return route.fulfill({ status: 503 });
        return route.fulfill({
          json:
            api.user === 'budi'
              ? []
              : [
                  {
                    id: 'grant',
                    name: 'Assistant'.repeat(16),
                    client: 'https://' + host,
                    songs: ['Live set'],
                    drafts: false,
                    speech: false,
                    expiresAt: '2030-06-04T18:00:00Z',
                  },
                ],
        });
      });
      await studio(page);
      await openAccount(page, 'Assistants');
      await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
      await button(page, 'Try again').click();
      await expect(page.getByText(host, { exact: true })).toBeVisible();
      for (const width of [320, 768, 1366]) {
        await page.setViewportSize({ width, height: 768 });
        const list = page.getByRole('list').filter({ hasText: host });
        await expect(list).toContainText('Read only');
        expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      }
      expect(owners).toEqual([api.user, api.user]);
      api.user = 'budi';
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await expect(page.getByText('No connected assistants.')).toBeVisible();
      await expect(page.getByText(host)).toHaveCount(0);
      expect(owners.at(-1)).toBe('budi');
    });
}

if (process.env.ACCOUNT_API_ORIGIN && sync) {
  test('@mobile File and song shortcuts share Library and return to the opener', async ({
    page,
  }) => {
    await enable(page, server());
    await page.locator('.cue-block').first().click();
    const compact = await page
      .locator('.compact-title-btn')
      .isVisible()
      .catch(() => false);
    const file = compact ? page.locator('.compact-title-btn') : button(page, 'File');
    await file.click();
    await button(page, 'Library').click();
    await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();
    await button(page, 'Back to Studio').click();
    await expect(file).toBeFocused();
    const song = compact ? page.locator('.compact-title-btn') : button(page, 'Song actions');
    if (compact)
      await expect(page.locator('.compact-sync')).toHaveAttribute('aria-label', 'Synced');
    else await expect(song).toHaveAccessibleDescription('Synced');
    for (const name of ['Manage sync', 'Version history']) {
      await song.click();
      await button(page, name).click();
      const detail = page.getByRole('dialog', { name, exact: true });
      await expect(detail).toBeVisible();
      await expect(detail).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(detail).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();
      await button(page, 'Back to Studio').click();
      await expect(song).toBeFocused();
      await expect(page.locator('.cue-block[aria-pressed=true]')).toHaveCount(1);
    }
  });

  test('song actions follow feature flags, playback, mode and cue drag', async ({ page }) => {
    const sharing = process.env.STUDIO_SHARING === 'true';
    const cloud = server();
    await enable(page, cloud);
    const actions = button(page, 'Song actions');
    await actions.click();
    await expect(button(page, 'Manage sync')).toBeVisible();
    await expect(button(page, 'Share this song')).toHaveCount(sharing ? 1 : 0);
    await expect(button(page, 'Review assistant drafts')).toHaveCount(mcp ? 1 : 0);
    await page.keyboard.press('Escape');
    await expect(actions).toBeFocused();
    const cue = page.locator('.cue-block').first();
    await cue.hover();
    await page.mouse.down();
    await actions.press('Enter');
    await expect(button(page, 'Manage sync')).toBeVisible();
    await expect(button(page, 'Share this song')).toHaveCount(sharing ? 1 : 0);
    await expect(button(page, 'Review assistant drafts')).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.mouse.up();
    await button(page, 'Play').click();
    await expect(button(page, 'Stop')).toBeVisible();
    await actions.click();
    await expect(button(page, 'Manage sync')).toBeVisible();
    await expect(button(page, 'Share this song')).toHaveCount(0);
    await expect(button(page, 'Review assistant drafts')).toHaveCount(0);
    await expect(button(page, 'Version history')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await button(page, 'Stop').click();
    await expect(actions).toBeVisible();
    await enterLive(page);
    await expect(actions).toHaveCount(0);
  });
}
