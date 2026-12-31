import type { Page } from '@playwright/test';
import { buildMcue } from '../src/lib/mcue';
import {
  test,
  expect,
  button,
  demo,
  openDemo,
  openTools,
  closeTools,
  setLocale,
  pick,
  pulse,
} from './fixtures';

const rect = async (page: Page, selector: string) => {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error('Missing ' + selector);
  return {
    x: Math.round(box.x),
    y: Math.round(box.y),
    width: Math.round(box.width),
    height: Math.round(box.height),
  };
};

function customProject() {
  const project = structuredClone(demo.project);
  const base = project.song.sections[0]!;
  project.song.sections = Array.from({ length: 18 }, (_, index) => ({
    ...base,
    id: 'long' + index,
    name: 'Long section ' + index + ' ' + 'A'.repeat(30),
  }));
  project.song.references = Array.from({ length: 4 }, (_, index) => ({
    name: `unconnected-ref-${index + 1}.wav`,
    size: 8000,
    sha256: index.toString(16).padStart(64, 'a'),
    gain: 0.7,
    offset: 0,
  }));
  project.song.cues = project.song.cues.map((cue, index) => ({
    ...cue,
    sectionId: 'long0',
    bar: 1,
    beat: index + 1,
  }));
  return project;
}

test('Project sheet edits titles, groups files and preserves cancel and focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page);
  const titleButton = page.locator('.compact-title-btn');
  await titleButton.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT');
  await expect(dialog.getByLabel('Song title')).toHaveValue('Sound Check');
  await expect(dialog).toContainText('Sections 3 · 0:24 · Cues 2');
  await expect(dialog).toContainText('Stored on this device');
  for (const name of ['New', 'Open .mcue', 'Save .mcue'])
    await expect(dialog.getByRole('button', { name, exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Library', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(titleButton).toBeFocused();

  await titleButton.click();
  const title = page.getByLabel('Song title');
  await title.fill('Rehearsal');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(titleButton).toContainText('Rehearsal');
  await page.keyboard.press('Control+z');
  await expect(titleButton).toContainText('Sound Check');
  await page.keyboard.press('Control+Shift+z');
  await expect(titleButton).toContainText('Rehearsal');

  await titleButton.click();
  page.once('dialog', (confirm) => confirm.dismiss());
  await page.getByRole('dialog').getByRole('button', { name: 'New', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(titleButton).toContainText('Rehearsal');
  await titleButton.click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('dialog').getByRole('button', { name: 'Open .mcue', exact: true }).click();
  await (await chooser).setFiles([]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(titleButton).toBeFocused();
  await expect(titleButton).toContainText('Rehearsal');
});

test('Inspector stays closed until requested, shows medium and expanded, and keeps order selectable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page);
  const before = await rect(page, '.arrange-scroll');
  const cue = page.locator('.cue-block').first();
  await cue.click();
  await expect(page.locator('.inspector')).toHaveCount(0);
  await expect(page.locator('[data-panel-action="inspector"]')).toHaveClass(/has-selection/);
  expect(await rect(page, '.arrange-scroll')).toEqual(before);

  const action = page.locator('[data-panel-action="inspector"]');
  await action.click();
  const medium = await rect(page, '.inspector-medium');
  expect(medium.height / 844).toBeGreaterThanOrEqual(0.45);
  expect(medium.height / 844).toBeLessThanOrEqual(0.56);
  await expect(button(page, 'Play')).toBeVisible();
  await button(page, 'Play').click();
  await expect(button(page, 'Stop')).toBeVisible();
  await button(page, 'Stop').click();
  await expect(button(page, 'Play')).toBeVisible();

  const order = button(page, 'Section order');
  await expect(order).toHaveAttribute('aria-expanded', 'false');
  await order.click();
  await expect(page.locator('.arrange-section-list')).toBeVisible();
  await expect(page.locator('.section-order-name')).toHaveCount(3);
  await expect(page.getByLabel(/Cue text/)).toHaveValue('Verse');
  await order.click();
  await expect(page.locator('.arrange-section-list')).toHaveCount(0);

  await page.locator('.arrange-ruler').click({ position: { x: 80, y: 10 } });
  await expect(order).toHaveAttribute('aria-expanded', 'false');
  await order.click();
  await expect(page.locator('.section-order-name')).toHaveCount(3);
  await expect(page.getByLabel('Section name')).toHaveValue('Intro');
  await order.click();
  await expect(page.getByLabel('Section name')).toHaveValue('Intro');

  await page.locator('.ref-lane .lane-empty-btn').first().click();
  await expect(button(page, 'Connect file')).toBeVisible();
  await expect(order).toBeVisible();
  await expect(page.locator('.inspector input[type=range]')).toHaveCount(0);

  await cue.click();
  const menu = button(page, 'Cue actions');
  await menu.click();
  for (const name of [
    'Cut',
    'Copy',
    'Paste at the playhead',
    'Duplicate',
    'Select all cues',
    'Clear selection',
    'Delete selected cues',
  ])
    await expect(page.getByRole('menuitem', { name, exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();

  await button(page, 'Expand').click();
  const expanded = await rect(page, '.inspector-expanded');
  expect(expanded.y).toBeGreaterThanOrEqual(52);
  expect(expanded.y + expanded.height).toBeLessThanOrEqual(845);
  await expect(button(page, 'Collapse')).toBeVisible();
  await button(page, 'Collapse').click();
  await expect(page.locator('.inspector-medium')).toBeVisible();
  await button(page, 'Play').click();
  await button(page, 'Expand').click();
  const quickStop = page
    .locator('.inspector-expanded')
    .getByRole('button', { name: 'Stop', exact: true });
  await expect(quickStop).toBeVisible();
  await quickStop.click();
  await expect(button(page, 'Play')).toHaveCount(1);
  await button(page, 'Collapse').click();
  await page.locator('.panel-close').click();
  await expect(page.locator('.inspector')).toHaveCount(0);
  await expect(action).toBeFocused();
  await action.click();
  await expect(page.locator('.inspector-medium')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.inspector')).toHaveCount(0);
  await expect(action).toBeFocused();
});

test('long section order, unavailable references and four reference rows stay reachable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/studio');
  await expect(page.locator('main.studio')).toBeVisible();
  const project = customProject();
  await page.locator('input[type=file]').setInputFiles({
    name: 'long-list.mcue',
    mimeType: 'application/zip',
    buffer: Buffer.from(buildMcue(project, demo.audio)),
  });
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await expect(page.locator('.ref-track-head')).toHaveCount(4);
  const heads = page.locator('.ref-heads-scroll');
  expect(await heads.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await page.locator('.ref-track-head').last().scrollIntoViewIfNeeded();
  await expect(page.locator('.ref-track-head').last()).toBeInViewport();

  await page.locator('[data-panel-action="inspector"]').click();
  await expect(page.locator('.inspector-medium')).toBeVisible();
  const order = button(page, 'Section order');
  await order.click();
  await expect(page.locator('.section-order-name')).toHaveCount(18);
  const last = page.locator('.section-order-name').last();
  await last.scrollIntoViewIfNeeded();
  await last.focus();
  await expect(last).toBeInViewport();
  await last.click();
  await expect(page.locator('.arrange-section-list')).toBeVisible();
  await expect(page.getByLabel('Section name')).toHaveValue(
    project.song.sections[17]!.name.slice(0, 40),
  );

  await page.locator('.ref-lane .lane-empty-btn').first().click();
  await expect(button(page, 'Connect file')).toBeVisible();
  await expect(page.locator('.inspector input[type=range]')).toHaveCount(0);

  await page.locator('[data-panel-action="mixer"]').click();
  await expect(page.locator('.mixer-panel')).toBeVisible();
  await expect(page.locator('.mixer-panel .mixer-channel')).toHaveCount(6);
  await expect(page.locator('.mixer-panel .master-meter')).toBeVisible();
  const channels = page.locator('.mixer-channels');
  expect(await channels.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await page.locator('.mixer-panel .mixer-channel').last().scrollIntoViewIfNeeded();
  await expect(page.locator('.mixer-panel .mixer-channel').last()).toBeInViewport();
  await expect(page.locator('.mixer-panel .master-meter')).toBeVisible();
});

test('Mixer is non-modal, shares state and restores context from routing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page);
  await page.locator('[data-panel-action="mixer"]').click();
  const panel = page.locator('.mixer-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(button(page, 'Play')).toBeVisible();
  await page.locator('.arrange-ruler').click({ position: { x: 80, y: 10 } });
  await expect(page.locator('.transport-time')).not.toHaveText('0:00 / 0:24');
  await expect(page.locator('.arrange-grid .master-meter')).toHaveCount(0);
  await expect(panel.locator('.master-meter')).toBeVisible();
  await expect(panel.locator('.master-scale span')).toHaveText(['0', '−12', '−24', '−48', '−60']);
  const rows = panel.locator('.mixer-channel');
  await expect(rows).toHaveCount(3);
  for (const row of await rows.all()) {
    await expect(row.locator('.track-label')).toBeVisible();
    await expect(row.locator('.track-gain-value')).toContainText('%');
    await expect(row.locator('.track-gain')).toBeVisible();
    await expect(row.locator('.meter')).toBeVisible();
    await expect(row.locator('.mute-btn')).toBeVisible();
  }
  const mixerMute = panel.locator('.track-head-click .mute-btn');
  const headMute = page.locator('.track-heads .track-head-click .mute-btn');
  await mixerMute.click();
  await expect(headMute).toHaveAttribute('aria-pressed', 'true');
  await headMute.click();
  await expect(mixerMute).toHaveAttribute('aria-pressed', 'false');
  const gain = panel.locator('.track-head-click .track-gain');
  const value = panel.locator('.track-head-click .track-gain-value');
  const beforeGain = Number((await value.textContent())!.replace('%', ''));
  await gain.press('ArrowLeft');
  await expect
    .poll(async () => Number((await value.textContent())!.replace('%', '')))
    .toBe(beforeGain - 5);

  await panel.getByRole('button', { name: 'Routing', exact: true }).click();
  await expect(panel.getByRole('heading', { name: 'Routing' })).toBeVisible();
  const routes = panel.getByRole('group', { name: 'Routing' }).getByRole('combobox');
  await expect(routes).toHaveCount(3);
  await expect(panel.getByRole('button', { name: 'Reset routing' })).toBeDisabled();
  await routes.first().selectOption('left');
  await expect(page.locator('.track-heads .output-side')).toHaveText('L');
  await expect(panel.getByRole('button', { name: 'Reset routing' })).toBeEnabled();
  await panel.getByRole('button', { name: 'Back to mixer', exact: true }).click();
  await expect(panel.getByRole('heading', { name: 'Mixer' })).toBeVisible();
  await panel.getByRole('button', { name: 'Routing', exact: true }).click();
  await expect(routes.first()).toHaveValue('left');
  await panel.getByRole('button', { name: 'Reset routing' }).click();
  await expect(routes.first()).toHaveValue('stereo');
  await expect(page.locator('.track-heads .output-side')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Back to mixer', exact: true }).click();
  await panel.locator('.panel-close').click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('[data-panel-action="mixer"]')).toBeFocused();

  await button(page, 'Play').click();
  await page.locator('[data-panel-action="mixer"]').click();
  await panel.getByRole('button', { name: 'Routing', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('.transport .compact-play')).toHaveAttribute('aria-label', 'Play');
});

test('Tools, selection bar and sheet closing preserve clipboard, mode and timeline geometry', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page);
  await page.locator('.cue-block').first().click();
  await page.locator('[data-panel-action="inspector"]').click();
  await button(page, 'Cue actions').click();
  await page.getByRole('menuitem', { name: 'Copy', exact: true }).click();
  await page.locator('.panel-close').click();
  await page.keyboard.press('Escape');
  const before = await rect(page, '.arrange-scroll');

  await openTools(page);
  const tools = page.locator('.tools-panel');
  await expect(tools.getByRole('heading', { name: 'View' })).toBeVisible();
  await expect(tools.getByRole('heading', { name: 'Rehearsal' })).toBeVisible();
  await expect(tools.getByRole('heading', { name: 'Cue' })).toBeVisible();
  const zoom = page.getByLabel('Timeline zoom');
  await expect(zoom).toHaveValue('40');
  await expect(zoom).toHaveAttribute('min', '16');
  await expect(zoom).toHaveAttribute('max', '160');
  await zoom.press('End');
  await expect(zoom).toHaveValue('160');
  expect(await rect(page, '.arrange-content')).toHaveProperty('width', expect.any(Number));
  expect((await rect(page, '.arrange-content')).width).toBeGreaterThanOrEqual(3900);
  await zoom.press('Home');
  await expect(tools.getByRole('button', { name: 'Select cues', exact: true })).toBeVisible();
  await expect(tools.getByRole('button', { name: 'Select all cues', exact: true })).toBeEnabled();
  await expect(tools.getByRole('button', { name: 'Render all cues', exact: true })).toBeEnabled();
  await expect(tools.getByRole('button', { name: 'Paste at the playhead' })).toBeEnabled();
  await tools.getByRole('button', { name: 'Select cues', exact: true }).click();

  const bar = page.locator('.responsive-actions.selection-mode');
  await expect(bar).toBeVisible();
  await expect(bar.locator('.selection-count')).toHaveText('0 selected');
  await expect(bar.getByRole('button', { name: 'Clear selection', exact: true })).toBeDisabled();
  await expect(bar.getByRole('button', { name: 'Done', exact: true })).toBeEnabled();
  expect(await rect(page, '.arrange-scroll')).toEqual(before);
  const actions = await bar
    .locator('.selection-bar > button, .selection-bar .responsive-cue-actions button')
    .allTextContents();
  expect(actions).toEqual(['Cut', 'Copy', 'Paste', 'Delete', '']);
  await bar.locator('[data-actions="more"]').click();
  const duplicate = page.getByRole('menuitem', { name: 'Duplicate', exact: true });
  await expect(duplicate).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('menuitem', { name: 'Clear selection', exact: true })).toBeVisible();
  await page.getByRole('menuitem', { name: 'Select all cues', exact: true }).click();
  await expect(bar.locator('.selection-count')).toHaveText('2 selected');
  await expect(bar.getByRole('button', { name: 'Clear selection', exact: true })).toBeEnabled();
  await expect(bar.getByRole('button', { name: 'Done', exact: true })).toBeEnabled();
  expect(await rect(page, '.arrange-scroll')).toEqual(before);
  await bar.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(bar).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Done', exact: true })).toBeDisabled();
  await expect(bar.getByRole('button', { name: 'Clear selection', exact: true })).toBeEnabled();
  await bar.getByRole('button', { name: 'Clear selection', exact: true }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.locator('.responsive-actions .action-item')).toHaveCount(4);

  await openTools(page);
  await page
    .locator('.tools-panel')
    .getByRole('button', { name: 'Select cues', exact: true })
    .click();
  await page.locator('.compact-title-btn').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('.responsive-actions.selection-mode')).toBeVisible();
  const paste = page
    .locator('.responsive-actions.selection-mode')
    .getByRole('button', { name: 'Paste at the playhead', exact: true });
  await expect(paste).toBeEnabled();
  await paste.click();
  await expect(page.locator('.cue-block')).toHaveCount(3);
  await expect(
    page.locator('.responsive-actions.selection-mode').locator('.selection-count'),
  ).toHaveText('1 selected');
});

test('tablet promotes rehearsal controls without duplication and phone More menu is bounded', async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openDemo(page);
  await expect(page.locator('.compact-rehearsal')).toBeVisible();
  await expect(
    page.locator('.compact-rehearsal').getByRole('combobox', { name: 'Snap' }),
  ).toBeVisible();
  await expect(
    page.locator('.compact-rehearsal').getByRole('button', { name: /Loop/ }),
  ).toBeVisible();
  await openTools(page);
  await expect(page.getByRole('heading', { name: 'Rehearsal', exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Snap' })).toHaveCount(1);
  await closeTools(page);
  expect((await rect(page, '.track-head-click')).height).toBe(68);
  expect((await rect(page, '.ref-track-head')).height).toBe(68);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/studio');
  await openDemo(page);
  expect((await rect(page, '.track-head-click')).height).toBe(56);
  expect((await rect(page, '.ref-track-head')).height).toBe(56);
  await expect(page.locator('.ref-track-head .mute-btn')).toHaveAccessibleName(/Mute Ref 1 · /);
  await expect(page.locator('.track-head-click .mute-btn')).toHaveAccessibleName(
    'Mute Click (metronome)',
  );
  const more = page.locator('.compact-more');
  await more.click();
  const menu = page.getByRole('dialog');
  await expect(menu.getByRole('combobox', { name: 'Language' })).toBeVisible();
  await expect(menu.getByRole('link', { name: /Tutorial/ })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Keyboard shortcuts' })).toBeVisible();
  await expect(menu).toContainText('Timeline guidance');
  await expect(menu.getByRole('button', { name: 'Add', exact: true })).toHaveCount(0);
  await expect(menu.getByRole('button', { name: 'Mixer', exact: true })).toHaveCount(0);
  await expect(menu.getByRole('button', { name: 'File', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(more).toBeFocused();
  await setLocale(page, 'id');
  await expect(page.locator('.responsive-actions .action-item')).toHaveText([
    'Tambah',
    'Mixer',
    'Inspector',
    'Alat',
  ]);
});

test('Add sheet reference picker adds local audio and keeps selection manual', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page);
  await page.locator('[data-panel-action="add"]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Choose a local audio file. It stays on this device.');
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: '+ Add reference', exact: true }).click();
  await (await chooser).setFiles(pulse(1));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.ref-track-head')).toHaveCount(2);
  await expect(page.locator('.inspector')).toHaveCount(0);
  await expect(page.locator('[data-panel-action="inspector"]')).toHaveClass(/has-selection/);
  await expect(page.locator('.ref-heads-scroll .ref-track-head .track-gain')).toHaveCount(0);
  await pick(page, '+ Add reference', pulse(2));
  await expect(page.locator('.ref-track-head')).toHaveCount(3);
});
