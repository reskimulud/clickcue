import { AxeBuilder } from '@axe-core/playwright';
import type { Page, Locator } from '@playwright/test';
import {
  button,
  expect,
  test,
  openDemo,
  studio,
  enterLive,
  setLocale,
  ensureInspector,
} from './fixtures';

const item = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: true });
const menu = (page: Page) => page.getByRole('menu');
const cues = (page: Page) => page.locator('.cue-block');
const selected = (page: Page) => page.locator('.cue-block[aria-pressed=true]');
async function inside(page: Page) {
  const position = await page.getByRole('dialog').boundingBox();
  expect(position).toBeTruthy();
  expect(position!.x).toBeGreaterThanOrEqual(0);
  expect(position!.y).toBeGreaterThanOrEqual(0);
  expect(position!.x + position!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  expect(position!.y + position!.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
}
async function scan(page: Page) {
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
}
async function navigate(page: Page, trigger: Locator, name: string) {
  await trigger.press('Shift+F10');
  await expect(menu(page)).toHaveAccessibleName(name);
  const entries = page.getByRole('menuitem');
  await expect(entries.first()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(entries.last()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(entries.first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(entries.last()).toBeFocused();
  await page.keyboard.press('Home');
  await expect(entries.first()).toBeFocused();
  await inside(page);
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(trigger).toBeFocused();
}

test('@smoke navigate timeline, cue and section menus and return focus', async ({ page }) => {
  await openDemo(page);
  const timeline = button(page, 'Timeline actions');
  await navigate(page, timeline, 'Timeline actions');
  await navigate(page, cues(page).first(), 'Cue actions');
  await expect(selected(page)).toHaveCount(1);
  await page.locator('.arrange-ruler').click({ position: { x: 10, y: 5 } });
  await navigate(page, button(page, 'Section actions'), 'Section actions');
  await timeline.press('Enter');
  await expect(item(page, 'Undo')).toBeDisabled();
  await expect(item(page, 'Paste at the playhead')).toBeDisabled();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(cues(page)).toHaveCount(3);
  await expect(timeline).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect(cues(page)).toHaveCount(2);
});

test('right-click keeps playhead and group, retargets an unselected cue and restores focus after removal', async ({
  page,
}) => {
  await openDemo(page);
  const ruler = page.locator('.arrange-ruler');
  await ruler.click({ button: 'right', position: { x: 160, y: 6 } });
  await item(page, '+ Cue at playhead').click();
  await expect(selected(page).locator('.cue-block-meta')).toHaveText('1.1');
  await cues(page)
    .nth(1)
    .click({ modifiers: ['Shift'] });
  await expect(selected(page)).toHaveCount(2);
  await cues(page).first().click({ button: 'right' });
  await expect(selected(page)).toHaveCount(2);
  await page.keyboard.press('Delete');
  await expect(cues(page)).toHaveCount(3);
  await item(page, 'Copy').click();
  await cues(page).last().click({ button: 'right' });
  await expect(selected(page)).toHaveCount(1);
  await item(page, 'Delete selected cues').click();
  await expect(cues(page)).toHaveCount(2);
  await expect(cues(page).last()).toBeFocused();
  await button(page, 'Timeline actions').click();
  await item(page, 'Paste at the playhead').click();
  await expect(selected(page)).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(cues(page)).toHaveCount(2);
});

test('section order uses the targeted row, respects boundaries and shares undo', async ({
  page,
}) => {
  await openDemo(page);
  await page.locator('.arrange-ruler').click({ position: { x: 8, y: 8 } });
  await page.locator('.arrange-toggle').click();
  const names = page.locator('.section-order-name');
  await names.first().press('ContextMenu');
  await expect(item(page, 'Move up')).toBeDisabled();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await names.last().click({ button: 'right' });
  await expect(item(page, 'Move down')).toBeDisabled();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(names).toHaveText(['Intro', 'Chorus', 'Verse']);
  await expect(names.nth(1)).toBeFocused();
  await button(page, 'Undo').click();
  await expect(names).toHaveText(['Intro', 'Verse', 'Chorus']);
  await names.first().press('Shift+F10');
  await item(page, 'Duplicate section').click();
  await expect(names).toHaveCount(4);
});

test('Tab leaves the menu, native typing wins, and modal and Live shortcuts stay isolated', async ({
  page,
}) => {
  await studio(page);
  const title = page.getByLabel('Song title');
  await title.fill('Example');
  await title.press('Shift+F10');
  await expect(menu(page)).toHaveCount(0);
  await title.press('Escape');
  await title.press('End');
  await page.keyboard.type('?');
  await expect(title).toHaveValue('Example?');
  const trigger = button(page, 'Timeline actions');
  await trigger.click();
  await page.keyboard.press('Tab');
  await expect(menu(page)).toHaveCount(0);
  await expect(trigger).not.toBeFocused();
  await trigger.press('?');
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Keyboard shortcuts');
  await page.keyboard.press('Control+z');
  await expect(title).toHaveValue('Example?');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await item(page, 'Keyboard shortcuts').click();
  await button(page, 'Close').click();
  await expect(trigger).toBeFocused();
  await enterLive(page);
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('@a11y @mobile touch actions, viewport bounds and Indonesian help', async ({ page }, info) => {
  const tap = (target: Locator) => (info.project.use.hasTouch ? target.tap() : target.click());
  if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 568 });
  await openDemo(page);
  await setLocale(page, 'id');
  const compact = (await page.locator('.compact-more').count()) > 0;
  await tap(cues(page).first());
  if (compact) await ensureInspector(page);
  await tap(button(page, 'Aksi cue'));
  await expect(menu(page)).toHaveAccessibleName('Aksi cue');
  await inside(page);
  await scan(page);
  await info.attach('Cue menu', { body: await page.screenshot(), contentType: 'image/png' });
  await tap(item(page, 'Duplikat'));
  await expect(cues(page)).toHaveCount(3);
  if (compact) {
    const more = page.locator('.compact-more');
    await tap(more);
    await expect(page.getByRole('dialog')).toBeVisible();
    await tap(button(page, 'Pintasan keyboard'));
  } else {
    await tap(button(page, 'Aksi timeline'));
    await inside(page);
    await tap(item(page, 'Pintasan keyboard'));
  }
  const help = page.getByRole('dialog', { name: 'Pintasan keyboard' });
  const mac = await page.evaluate(() => /Mac|iPad|iPhone/.test(navigator.platform));
  await expect(help).toContainText(mac ? '⌘⇧Z' : 'Ctrl+Shift+Z');
  await inside(page);
  await scan(page);
  await info.attach('Shortcut help', { body: await page.screenshot(), contentType: 'image/png' });
  await tap(help.getByRole('button', { name: 'Tutup', exact: true }));
  if (compact) await expect(page.locator('.compact-more')).toBeFocused();
  else await expect(button(page, 'Aksi timeline')).toBeFocused();
  const ruler = page.locator('.arrange-ruler');
  const position = { x: 8, y: 8 };
  if (info.project.use.hasTouch) await ruler.tap({ position });
  else await ruler.click({ position });
  await tap(button(page, 'Aksi bagian'));
  await inside(page);
  await tap(page.getByRole('dialog').getByRole('button', { name: 'Tutup', exact: true }));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test('ruler names work without a pointer and section deletion can be cancelled', async ({
  page,
}) => {
  await openDemo(page);
  const verse = page.locator('.ruler-section-name').nth(1);
  await verse.press('Enter');
  await expect(page.getByLabel('Section name')).toHaveValue('Verse');
  await navigate(page, verse, 'Section actions');
  const intro = page.locator('.ruler-section-name').first();
  await intro.press('Shift+F10');
  const confirmation = page.waitForEvent('dialog').then(async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    await dialog.dismiss();
  });
  await item(page, 'Delete section').click();
  await confirmation;
  await expect(intro).toBeFocused();
  await expect(cues(page)).toHaveCount(2);
  await expect(button(page, 'Undo')).toBeDisabled();
});

test('Mac hints, help focus and outside dismissal at a narrow height', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'platform', { value: 'MacIntel' }),
  );
  await page.setViewportSize({ width: 768, height: 300 });
  await openDemo(page);
  if (await page.locator('.compact-more').count()) {
    const more = page.locator('.compact-more');
    await more.click();
    await button(page, 'Keyboard shortcuts').click();
    await expect(page.getByRole('dialog')).toContainText('⌘⇧Z');
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused();
  } else {
    const help = button(page, 'Help');
    await help.click();
    await button(page, 'Keyboard shortcuts').click();
    await expect(page.getByRole('dialog')).toContainText('⌘⇧Z');
    await page.keyboard.press('Escape');
    await expect(help).toBeFocused();
  }
  const first = cues(page).first();
  await first.press('Shift+F10');
  await inside(page);
  await expect(item(page, 'Copy')).toContainText('⌘C');
  await page.mouse.click(2, 2);
  await expect(menu(page)).toHaveCount(0);
  await expect(first).toBeFocused();
  await first.press('Meta+d');
  await expect(cues(page)).toHaveCount(3);
});
