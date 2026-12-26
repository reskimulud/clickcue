import { test, expect, button, openDemo, enterLive, pick, drums, observeMix } from './fixtures';

test('mixer changes reach the active audio graph and survive stop and replay', async ({ page }) => {
  const mix = await observeMix(page);
  await openDemo(page);
  await page.locator('.ref-lane .lane-empty-btn').click();
  await pick(page, 'Connect file', drums);
  await expect(page.locator('.waveform-canvas')).toBeVisible();
  const tracks = page.locator('.track-head-mix');
  await button(page, 'Play').click();
  await expect.poll(mix).toEqual([100, 85, 100, 55]);
  for (const track of await tracks.all()) {
    await track.locator('.mute-btn').click();
    await expect(track.locator('.mute-btn')).toHaveAttribute('aria-pressed', 'true');
  }
  await expect.poll(mix).toEqual([100, 0, 0, 0]);
  await button(page, 'Stop').click();
  await expect.poll(mix).toEqual([]);
  await button(page, 'Play').click();
  await expect.poll(mix).toEqual([100, 0, 0, 0]);
  for (const track of await tracks.all()) await track.locator('.mute-btn').click();
  await expect.poll(mix).toEqual([100, 85, 100, 55]);
  await tracks.first().locator('input').press('Home');
  await expect.poll(mix).toEqual([100, 0, 100, 55]);
  await enterLive(page);
  await expect.poll(mix).toEqual([]);
});

test('@smoke Live Mode handles count-in, section jumps and keyboard transport', async ({
  page,
}) => {
  await openDemo(page);
  await enterLive(page);
  await page.locator('.live-section-name').click();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.live-section-name')).toHaveText('Verse');
  await page.keyboard.press('Space');
  await expect(page.locator('.count-in')).toBeVisible();
  await expect(page.locator('.count-in')).toBeHidden();
  await expect(page.locator('.live-position')).toContainText('Bar');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.live-section-name')).toHaveText('Intro');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Ready to start')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByText('Now playing')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByText('Ready to start')).toBeVisible();
});
