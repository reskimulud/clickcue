import { test, expect, button, openDemo, studio, addTracks, demo } from './fixtures';
import { buildMcue } from '../src/lib/mcue';

test('the desktop mixer and Inspector leave all remaining width to the timeline', async ({
  page,
}) => {
  await openDemo(page);
  const timeline = page.locator('.arrange-scroll');
  const toggle = button(page, 'Project inspector');
  const zoom = page.getByLabel('Timeline zoom');
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
    [2560, 1440],
  ]) {
    await page.setViewportSize({ width, height });
    for (const open of [true, false]) {
      await expect(toggle).toHaveAttribute('aria-expanded', String(open));
      const rect = (await timeline.boundingBox())!;
      expect(rect.width).toBeGreaterThanOrEqual(width - (open ? 536 : 216));
      expect(rect.height).toBeGreaterThanOrEqual(height - 108);
      expect(rect.x).toBe(open ? 488 : 168);
      await expect(zoom).toHaveValue('40');
      await toggle.click();
      await expect(toggle).toBeFocused();
    }
  }
  for (const key of ['Home', 'ArrowRight', 'End']) {
    await zoom.press(key);
    const px = Number(await zoom.inputValue());
    const position = () =>
      page
        .locator('.cue-block')
        .first()
        .evaluate(
          (el) =>
            el.getBoundingClientRect().x -
            document.querySelector('.arrange-content')!.getBoundingClientRect().x,
        );
    const left = await position();
    await toggle.click();
    expect(await position()).toBe(left);
    await page.locator('.cue-block').first().click();
    await expect(page.locator('.inspector')).toBeHidden();
    await toggle.click();
    await expect(page.getByLabel(/Cue text/)).toBeVisible();
    await expect(zoom).toHaveValue(String(px));
  }
});

test('Section order is independent of selection, playhead and inspector fields', async ({
  page,
}) => {
  await openDemo(page);
  const order = button(page, 'Section order');
  const clock = page.locator('.transport-time');
  const cues = page.locator('.cue-block');
  await order.click();
  await expect(page.locator('.section-order-name')).toHaveCount(3);
  await expect(page.locator('.inspector-empty-hint')).toBeVisible();
  await page.locator('.arrange-ruler').click({ position: { x: 80, y: 10 } });
  const time = await clock.textContent();
  await expect(page.getByLabel('Section name')).toHaveValue('Intro');
  await order.click();
  await expect(page.getByLabel('Section name')).toHaveValue('Intro');
  await cues.first().click();
  const text = page.getByLabel(/Cue text/);
  await text.fill('Before the count');
  await order.press('Enter');
  await expect(text).toHaveValue('Before the count');
  await expect(clock).toHaveText(time!);
  await cues.last().click({ modifiers: ['Shift'] });
  await expect(page.locator('.cue-group-info')).toBeVisible();
  await expect(order).toHaveAttribute('aria-expanded', 'true');
  await page.locator('.ref-lane .lane-empty-btn').click();
  await expect(button(page, 'Connect file')).toBeVisible();
  await expect(page.locator('.inspector input[type=range]')).toHaveCount(0);
  await expect(page.locator('.ref-track-head .track-gain')).toHaveCount(1);
  await button(page, 'Duplicate section: Chorus').click();
  await expect(page.locator('.section-order-name').last()).toHaveText('Copy of Chorus');
  await button(page, 'Undo').click();
  await expect(page.locator('.section-order-name')).toHaveCount(3);
});

test('dense cue rows and long lists leave aligned, scrollable reference tracks', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 550 });
  await studio(page);
  const project = structuredClone(demo.project);
  const song = project.song;
  song.references = [];
  song.sections.push(
    ...Array.from({ length: 18 }, (_, index) => ({
      ...song.sections[0]!,
      id: 'extra' + index,
      name: 'A'.repeat(40),
    })),
  );
  song.cues = Array.from({ length: 7 }, (_, index) => ({ ...song.cues[0]!, id: 'cue' + index }));
  await page.locator('input[type=file]').setInputFiles({
    name: 'dense.mcue',
    mimeType: 'application/zip',
    buffer: Buffer.from(buildMcue(project, demo.audio)),
  });
  await expect(page.locator('.cue-block')).toHaveCount(7);
  await addTracks(page, 5);
  await button(page, 'Section order').click();
  const last = page.locator('.section-order-name').last();
  await last.focus();
  await expect(last).toBeInViewport();
  await expect(page.locator('.ref-group-head .ref-add-btn')).toHaveAccessibleName(
    '+ Add reference',
  );
  await page.locator('.arrange-panel').evaluate((el) => (el.scrollTop = el.scrollHeight));
  const lane = page.locator('.ref-lane');
  const head = page.locator('.ref-track-head');
  const top = async (index: number) =>
    Math.abs((await lane.nth(index).boundingBox())!.y - (await head.nth(index).boundingBox())!.y);
  expect(await top(0)).toBeLessThan(1);
  await page.locator('.ref-lanes-scroll').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect.poll(() => top(4)).toBeLessThan(1);
  await expect(head.last()).toBeInViewport();
  await expect(lane.last()).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(550);
});
