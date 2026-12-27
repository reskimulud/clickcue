import { test, expect, studio, enterLive, addTracks } from './fixtures';

const sizes = [
  [1440, 900],
  [1280, 720],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [320, 640],
];
const snapshots = [1440, 768, 390];
for (const [width, height] of sizes) {
  test(`@visual layout at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    async function check(name: string) {
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        name,
      ).toBeLessThanOrEqual(width);
      if (snapshots.includes(width))
        await expect.soft(page).toHaveScreenshot(`${name}-${width}.png`);
    }
    await page.goto('/');
    await expect(page.locator('h1')).toContainText('Stay on beat.');
    await check('landing');
    if (snapshots.includes(width)) {
      await page.locator('.lp-screen').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await check('dialog');
    }
    await page.goto('/tutorial');
    await expect(page.locator('h1')).toHaveText('ClickCue Tutorial');
    await check('tutorial');
    await page.goto('/tutorial/introduction');
    await expect(page.locator('.guide-video button')).toBeVisible();
    await check('lesson');
    await studio(page);
    await check('editor');
    if (snapshots.includes(width)) {
      await addTracks(page, 3);
      await expect(page.locator('.notice')).toBeVisible();
      await check('tracks-toast');
      await page.getByLabel('Close notification').click();
      await page.locator('.arrange-ruler').click({ position: { x: 5, y: 10 } });
      await page.locator('.arrange-toggle').click();
      await expect(page.locator('.arrange-section-list')).toBeVisible();
      await check('arrangement');
    }
    await enterLive(page);
    await expect(page.locator('[data-check=assets] dd')).not.toHaveText('Checking…');
    await check('live');
  });
}
