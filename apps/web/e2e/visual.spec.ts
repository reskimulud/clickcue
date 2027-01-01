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
      if (
        !(await page
          .locator('.arrange-toggle')
          .isVisible()
          .catch(() => false))
      ) {
        const inspector = page.locator('[data-panel-action="inspector"]');
        if (await inspector.count()) await inspector.click();
        else await page.locator('.transport .inspector-toggle').click();
      }
      await page.locator('.arrange-toggle').click();
      await expect(page.locator('.arrange-section-list')).toBeVisible();
      await check('arrangement');
    }
    await enterLive(page);
    await expect(page.locator('[data-check=assets] dd')).not.toHaveText('Checking…');
    await check('live');
  });
}

test('@visual Live transport stays centered beside the sidebar and scrolls in a stacked layout', async ({
  page,
}) => {
  await studio(page);
  await enterLive(page);
  await page.evaluate(() => document.fonts.ready);
  const panel = page.locator('.live-panel');
  const measure = () =>
    panel.evaluate((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      const header = document.querySelector('.studio-header')!.getBoundingClientRect();
      const sidebar = document.querySelector('.live-sidebar')!.getBoundingClientRect();
      return {
        top,
        gapAbove: top - header.bottom,
        gapBelow: innerHeight - bottom,
        sidebarTop: sidebar.top,
      };
    });
  for (const [width, height, layout] of [
    [1440, 900, 'wide'],
    [1025, 480, 'landscape'],
    [1024, 768, 'compact'],
    [390, 844, 'phone'],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('main.studio')).toHaveAttribute('data-layout', layout);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const before = await measure();
    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }),
    );
    const after = await measure();
    expect(after.sidebarTop).toBeLessThan(before.sidebarTop);
    if (width > 1024) {
      expect(before.gapAbove).toBeGreaterThan(0);
      expect(before.gapAbove).toBeCloseTo(before.gapBelow, 0);
      expect(after.top).toBeCloseTo(before.top, 0);
      await expect(page.locator('.live-main')).toBeInViewport();
    } else {
      expect(before.sidebarTop).toBeGreaterThan(before.top);
      expect(after.top).toBeLessThan(before.top);
    }
  }
});
