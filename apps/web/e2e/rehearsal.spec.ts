import { AxeBuilder } from '@axe-core/playwright';
import { type Locator } from '@playwright/test';
import {
  timelineAction,
  fileAction,
  test,
  expect,
  button,
  studio,
  enterLive,
  demoFile,
  addTracks,
  observeMix,
  setLocale,
  openTools,
} from './fixtures';

test('snap follows zoom and manual ticks survive selection, drag undo and paste', async ({
  page,
}) => {
  await studio(page);
  const zoom = page.getByLabel('Timeline zoom');
  const ruler = page.locator('.arrange-ruler');
  const snap = page.getByRole('combobox', { name: 'Snap' });
  const tick = page.getByLabel('Tick (0–959)');
  await expect(snap).toHaveValue('beat');
  await snap.selectOption('half');
  for (const [key, x] of [
    ['Home', 4],
    ['End', 40],
  ] as const) {
    await zoom.press(key);
    await ruler.click({ position: { x, y: 8 } });
    await button(page, '+ Cue at playhead').click();
    await expect(tick).toHaveValue('480');
    await button(page, 'Undo').click();
  }
  await snap.selectOption('off');
  await ruler.click({ position: { x: 20, y: 8 } });
  await button(page, '+ Cue at playhead').click();
  await expect(tick).toHaveValue('240');
  await tick.fill('123');
  await snap.selectOption('beat');
  const cue = page.locator('.cue-block').first();
  await cue.click();
  await expect(tick).toHaveValue('123');
  const box = (await cue.boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(box.x + 85, box.y + 5, { steps: 5 });
  await page.mouse.up();
  await expect(tick).toHaveValue('0');
  await button(page, 'Undo').click();
  await expect(tick).toHaveValue('123');
  await cue.press('Control+c');
  await snap.selectOption('half');
  await ruler.click({ position: { x: 125, y: 8 } });
  await (await timelineAction(page, 'Paste at the playhead')).click();
  await expect(page.locator('.cue-block-meta')).toHaveText(['1.1 +123', '1.2 +480']);
});

test('loop from a section or playhead, stop, disable, clear, switch mode and open', async ({
  page,
}, info) => {
  const mix = await observeMix(page);
  await page.addInitScript(() => {
    const times: number[] = [];
    Object.assign(window, { times });
    AudioBufferSourceNode.prototype.start = new Proxy(AudioBufferSourceNode.prototype.start, {
      apply(start, source, args) {
        times.push(args[0]);
        return Reflect.apply(start, source, args);
      },
    });
  });
  await studio(page);
  await addTracks(page, 1);
  const off = button(page, 'Loop · Off');
  const on = button(page, 'Loop · On');
  const range = page.locator('.loop-range');
  await page.locator('.ruler-section-name').first().press('Enter');
  await button(page, 'Section actions').click();
  await page.getByRole('menuitem', { name: 'Loop this section' }).click();
  await expect(range).toHaveCSS('width', '640px');
  await expect(on).toHaveAccessibleDescription('A · Start (s) 0 · B · End (s) 16');
  await on.click();
  await page.keyboard.press('Escape');
  await expect(on).toBeFocused();
  await page.locator('.arrange-ruler').click({ position: { x: 20, y: 8 } });
  await on.click();
  await button(page, 'Use playhead · B · End (s)').click();
  await button(page, 'Set range and enable loop').click();
  await expect(range).toHaveCSS('width', '20px');
  await button(page, 'Play').click();
  const times = () => page.evaluate<number[]>('window.times');
  await expect.poll(async () => (await times()).length).toBeGreaterThanOrEqual(3);
  await button(page, 'Stop').click();
  const starts = await times();
  expect(starts[2]! - starts[0]!).toBeCloseTo(1, 4);
  await expect.poll(mix).toEqual([]);
  await on.click();
  await button(page, 'Disable loop').click();
  await expect(range).toBeVisible();
  await off.click();
  await button(page, 'Enable loop').click();
  await button(page, 'Play').click();
  await expect.poll(mix).toHaveLength(4);
  await enterLive(page);
  await expect.poll(mix).toEqual([]);
  await expect(on).toHaveCount(0);
  await page.getByRole('tab', { name: 'Editor' }).click();
  await off.click();
  await button(page, 'Enable loop').click();
  await button(page, 'Play').click();
  await expect.poll(mix).toHaveLength(4);
  await on.click();
  await button(page, 'Clear loop').click();
  await expect(range).toHaveCount(0);
  await expect.poll(mix).toEqual([]);
  await off.click();
  await page.getByLabel('B · End (s)', { exact: true }).fill('0.1');
  await button(page, 'Set range and enable loop').click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('at least one beat');
  await page.getByLabel('B · End (s)', { exact: true }).fill('1.5');
  await button(page, 'Set range and enable loop').click();
  await expect(on).toBeVisible();
  await info.attach('Editor loop', { body: await page.screenshot(), contentType: 'image/png' });
  await button(page, 'Play').click();
  await expect.poll(mix).toHaveLength(4);
  await page.locator('input[type=file]').setInputFiles(demoFile);
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await expect.poll(mix).toEqual([]);
  await expect(range).toHaveCount(0);
  await expect(off).toBeVisible();
});

test('@a11y @mobile Indonesian loop controls work at narrow widths', async ({ page }, info) => {
  const tap = (target: Locator) => (info.project.use.hasTouch ? target.tap() : target.click());
  if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 568 });
  await studio(page);
  await setLocale(page, 'id');
  if (await page.locator('[data-panel-action="tools"]').count()) await openTools(page);
  await page.getByRole('combobox', { name: 'Snap' }).selectOption({ label: '½ ketuk' });
  await tap(button(page, 'Loop · Mati'));
  const dialog = page.getByRole('dialog', { name: 'Loop' });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  await info.attach('Rentang loop', { body: await page.screenshot(), contentType: 'image/png' });
  await tap(button(page, 'Atur rentang dan aktifkan loop'));
  await tap(button(page, 'Loop · Aktif'));
  await tap(button(page, 'Hapus loop'));
  await expect(button(page, 'Loop · Mati')).toBeVisible();
});

test('edits stop a loop, invalid anchors clear and failed imports preserve the range', async ({
  page,
}) => {
  const mix = await observeMix(page);
  await studio(page);
  const snap = page.getByRole('combobox', { name: 'Snap' });
  await snap.selectOption('off');
  await page.locator('.ruler-section-name').first().press('Enter');
  await button(page, 'Loop · Off').click();
  await page.getByLabel('B · End (s)', { exact: true }).fill('5');
  await button(page, 'Set range and enable loop').click();
  await button(page, 'Play').click();
  await expect.poll(mix).toHaveLength(3);
  await button(page, 'Increase BPM').click();
  await expect.poll(mix).toEqual([]);
  await expect(page.locator('.loop-range')).not.toHaveCSS('width', '200px');
  await page.getByLabel('Number of bars', { exact: true }).fill('1');
  await expect(page.locator('.loop-range')).toHaveCount(0);
  await button(page, 'Loop · Off').click();
  await button(page, 'Loop this section').click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'broken.mcue',
    mimeType: 'application/zip',
    buffer: Buffer.from('broken'),
  });
  await expect(page.locator('.notice.err')).toBeVisible();
  await expect(button(page, 'Loop · On')).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await fileAction(page, 'New');
  await expect(button(page, 'Loop · Off')).toBeVisible();
  await expect(page.locator('.loop-range')).toHaveCount(0);
  await expect(snap).toHaveValue('beat');
});
