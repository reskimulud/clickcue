import {
  test,
  expect,
  studio,
  openDemo,
  enterLive,
  addTracks,
  button,
  pick,
  drums,
  pulse,
} from './fixtures';

test('connect the correct WAV, reject a mismatch and preserve the track on duplicate import', async ({
  page,
}) => {
  await openDemo(page);
  await enterLive(page);
  await expect(page.locator('.live-warning')).toContainText('1 reference audio file');
  await page.getByRole('tab', { name: 'Editor' }).click();
  await page.locator('.ref-lane .lane-empty-btn').click();
  await pick(page, 'Connect file', pulse(1));
  await expect(page.locator('.notice')).toContainText('does not match');
  await pick(page, 'Connect file', drums);
  await expect(page.locator('.waveform-canvas')).toBeVisible();
  await pick(page, '+ Add reference', drums);
  await expect(page.locator('.notice')).toContainText('already added');
  await expect(page.locator('.ref-track-head')).toHaveCount(1);
  const waveform = page.locator('.ref-block');
  await button(page, 'Shift reference 10 milliseconds later').click();
  await expect.poll(() => waveform.evaluate((el) => parseFloat(el.style.left))).toBeCloseTo(0.4);
  await button(page, 'Reset').click();
  await expect(waveform).toHaveCSS('left', '0px');
  page.once('dialog', (d) => d.accept());
  await button(page, 'Delete').click();
  await expect(page.locator('.ref-track-head')).toHaveCount(0);
});

test('track heads and waveforms scroll together without shifting the ruler or inspector', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await studio(page);
  await addTracks(page, 8);
  await page.getByLabel('Timeline zoom').press('End');
  await page.locator('.arrange-ruler').click({ position: { x: 5, y: 8 } });
  const heads = page.locator('.ref-heads-scroll');
  const lanes = page.locator('.ref-lanes-scroll');
  const inspector = page.locator('.inspector');
  const ruler = page.locator('.arrange-ruler');
  const original = await ruler.boundingBox();
  const offsets = () =>
    page
      .locator('.ref-heads-scroll,.ref-lanes-scroll')
      .evaluateAll((items) => items.map((el) => el.scrollTop));
  await heads.hover({ position: { x: 10, y: 16 } });
  await page.mouse.wheel(0, 140);
  await expect
    .poll(async () => {
      const [a, b] = await offsets();
      return a > 0 && a === b;
    })
    .toBeTruthy();
  expect(await ruler.boundingBox()).toEqual(original);
  await lanes.hover({ position: { x: 14, y: 18 } });
  await page.mouse.wheel(0, -600);
  await expect.poll(offsets).toEqual([0, 0]);
  await page.mouse.wheel(200, 0);
  await expect
    .poll(() => page.locator('.arrange-scroll').evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
  expect(await inspector.evaluate((el) => el.scrollTop)).toBe(0);
  expect(await inspector.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(
    1,
  );
  expect(await heads.evaluate((el) => el.scrollLeft)).toBe(0);
});
