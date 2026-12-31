import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { buildMcue, parseMcue } from '../src/lib/mcue';
import {
  timelineAction,
  fileAction,
  test,
  expect,
  studio,
  button,
  demo,
  openDemo,
  enterLive,
  enterEditor,
  setLocale,
  openTools,
} from './fixtures';

const action = (page: Page, name: string) =>
  page.locator('.cue-toolbar').getByRole('button', { name, exact: true });
const blocks = (page: Page) => page.locator('.cue-block');
const selected = (page: Page) => page.locator('.cue-block[aria-pressed=true]');

async function mixedSong(page: Page) {
  await studio(page);
  const project = structuredClone(demo.project);
  const [first, second] = project.song.sections;
  first!.bars = 2;
  Object.assign(second!, { bpm: 90, beatsPerBar: 6, beatUnit: 8 });
  project.song.cues = project.song.cues.map((cue, i) => ({
    ...cue,
    sectionId: first!.id,
    bar: 1,
    beat: i ? 3 : 1,
  }));
  await page.locator('input[type=file]').setInputFiles({
    name: 'band.mcue',
    mimeType: 'application/zip',
    buffer: Buffer.from(buildMcue(project, demo.audio)),
  });
  await expect(blocks(page)).toHaveCount(2);
  return project;
}

test('@smoke group paste preserves musical offsets, clips and stable IDs across meters', async ({
  page,
}) => {
  const project = await mixedSong(page);
  await blocks(page).first().click();
  await blocks(page)
    .last()
    .click({ modifiers: ['Shift'] });
  await expect(selected(page)).toHaveCount(2);
  await action(page, 'Copy').click();
  await expect(button(page, 'Undo')).toBeDisabled();
  await page.locator('.arrange-ruler').click({ position: { x: 140, y: 8 } });
  await expect(selected(page)).toHaveCount(0);
  await (await timelineAction(page, 'Paste at the playhead')).click();
  await expect(selected(page).locator('.cue-block-meta')).toHaveText(['2.4', '1.2']);
  await expect(page.locator('.cue-group-info')).toContainText('Intro → Verse');
  await expect(page.locator('.cue-group-info')).toContainText('Audio ready for 2 of 2');
  await button(page, 'Undo').click();
  await expect(blocks(page)).toHaveCount(2);
  await expect(page.getByLabel('Section name')).toHaveValue('Intro');
  await button(page, 'Redo').click();
  await expect(selected(page)).toHaveCount(2);
  await (await timelineAction(page, 'Render all cues')).click();
  await expect(page.locator('.notice')).toContainText('All cues already have audio');
  const download = page.waitForEvent('download');
  await fileAction(page, 'Save .mcue');
  const buffer = await readFile(await (await download).path());
  const saved = parseMcue(buffer);
  const cues = saved.project.song.cues;
  expect(new Set(cues.map((c) => c.id)).size).toBe(4);
  expect(cues.slice(0, 2)).toEqual(project.song.cues);
  expect(cues.slice(2).map((c) => c.audioKey)).toEqual(project.song.cues.map((c) => c.audioKey));
  expect(saved.audio).toEqual(demo.audio);
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'saved.mcue', mimeType: 'application/zip', buffer });
  await expect(await timelineAction(page, 'Paste at the playhead')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(blocks(page).locator('.cue-block-meta')).toHaveText(['1.1', '1.3', '2.4', '1.2']);
  await blocks(page).last().click();
  await expect(button(page, 'Play cue')).toBeEnabled();
  await page.getByLabel(/Cue text/).fill('Different words');
  await expect(page.locator('.cue-block.pending')).toHaveCount(1);
});

test('keyboard selection, cut, paste, duplicate and delete each undo in one step', async ({
  page,
}) => {
  await mixedSong(page);
  const keys = page.keyboard;
  await blocks(page).first().press('Enter');
  await keys.press('Tab');
  await keys.press('Control+Space');
  await expect(selected(page)).toHaveCount(2);
  await keys.press('Control+x');
  await expect(blocks(page)).toHaveCount(0);
  await keys.press('Control+z');
  await expect(selected(page)).toHaveCount(2);
  await keys.press('Control+Shift+z');
  await expect(blocks(page)).toHaveCount(0);
  await keys.press('Control+v');
  await expect(selected(page)).toHaveCount(2);
  await keys.press('Meta+d');
  await expect(selected(page).locator('.cue-block-meta')).toHaveText(['1.4', '2.2']);
  await keys.press('Control+z');
  await expect(blocks(page)).toHaveCount(2);
  await expect(selected(page)).toHaveCount(2);
  await keys.press('Delete');
  await expect(blocks(page)).toHaveCount(0);
  await keys.press('Control+z');
  await expect(selected(page)).toHaveCount(2);
  await keys.press('Escape');
  await expect(selected(page)).toHaveCount(0);
  await blocks(page).first().press('Control+a');
  await expect(selected(page)).toHaveCount(2);
  await blocks(page).last().press('Control+Enter');
  await expect(selected(page)).toHaveCount(1);
  await blocks(page).last().press('Shift+Enter');
  await expect(selected(page)).toHaveCount(2);
});

test('reject a group past the end without changing the clipboard or history', async ({ page }) => {
  await openDemo(page);
  await blocks(page).first().click();
  await blocks(page)
    .last()
    .click({ modifiers: ['Control'] });
  await page.keyboard.press('Control+c');
  await page.locator('.arrange-ruler').click({ position: { x: 940, y: 8 } });
  await page.keyboard.press('Control+v');
  await expect(page.locator('.notice.err')).toContainText('do not fit');
  await expect(button(page, 'Undo')).toBeDisabled();
  await expect(blocks(page)).toHaveCount(2);
  await page.locator('.arrange-ruler').click({ position: { x: 0, y: 8 } });
  await page.keyboard.press('Meta+v');
  await expect(blocks(page)).toHaveCount(4);
  await expect(selected(page)).toHaveCount(2);
});

test('@mobile @a11y select and copy in Indonesian, clear the group and paste after Live Mode', async ({
  page,
}, info) => {
  await mixedSong(page);
  await setLocale(page, 'id');
  const responsive = (await page.locator('.responsive-actions').count()) > 0;
  const tap = async (item: ReturnType<typeof blocks>) =>
    info.project.use.hasTouch ? item.tap() : item.click();
  if (responsive) {
    await openTools(page);
    await tap(page.locator('.tools-panel').getByRole('button', { name: 'Pilih cue', exact: true }));
  } else {
    await tap(action(page, 'Pilih cue'));
  }
  await tap(blocks(page).first());
  await tap(blocks(page).last());
  if (responsive) {
    await tap(page.locator('.selection-inspector'));
    await expect(page.locator('.responsive-actions .selection-count')).toHaveText('2 dipilih');
  }
  await expect(page.locator('.cue-group-info')).toContainText('2 dipilih');
  if (responsive)
    await tap(page.locator('.selection-status').getByRole('button', { name: 'Selesai' }));
  else await tap(action(page, 'Selesai'));
  await expect(selected(page)).toHaveCount(2);
  await info.attach('Cue selection', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  });
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(scan.violations.map((v) => [v.id, v.nodes.map((node) => node.target)])).toEqual([]);
  if (responsive) {
    await tap(
      page.locator('.responsive-actions').getByRole('button', { name: 'Salin', exact: true }),
    );
    await tap(page.locator('.selection-status').getByRole('button', { name: 'Hapus pilihan' }));
    await expect(selected(page)).toHaveCount(0);
    await setLocale(page, 'en');
    await enterLive(page);
    await page.keyboard.press('Control+v');
    await enterEditor(page);
    await expect(blocks(page)).toHaveCount(2);
    await (await timelineAction(page, 'Paste at the playhead')).click();
    await expect(blocks(page)).toHaveCount(4);
    await expect(selected(page)).toHaveCount(2);
    page.once('dialog', (d) => d.accept());
    await fileAction(page, 'New');
    await page.locator('[data-panel-action="add"]').click();
    await button(page, '+ Cue at playhead').click();
    await expect(blocks(page)).toHaveCount(1);
    await openTools(page);
    await expect(
      page.locator('.tools-panel').getByRole('button', { name: 'Paste at the playhead' }),
    ).toHaveCount(0);
    await page.keyboard.press('Escape');
    return;
  }
  await tap(button(page, '2 dipilih · Aksi cue'));
  await tap(page.getByRole('menuitem', { name: 'Salin', exact: true }));
  await tap(action(page, 'Hapus pilihan'));
  await expect(selected(page)).toHaveCount(0);
  await setLocale(page, 'en');
  await enterLive(page);
  await page.keyboard.press('Control+v');
  await enterEditor(page);
  await expect(blocks(page)).toHaveCount(2);
  await tap(button(page, 'Timeline actions'));
  await tap(page.getByRole('menuitem', { name: 'Paste at the playhead' }));
  await expect(blocks(page)).toHaveCount(4);
  await expect(selected(page)).toHaveCount(2);
  page.once('dialog', (d) => d.accept());
  await fileAction(page, 'New');
  await button(page, '+ Cue at playhead').click();
  await expect(await timelineAction(page, 'Paste at the playhead')).toBeDisabled();
  await page.keyboard.press('Escape');
});

test('native text editing takes precedence over the internal clipboard', async ({ page }) => {
  await mixedSong(page);
  await blocks(page).first().click();
  await button(page, 'Cue actions').click();
  await page.getByRole('menuitem', { name: 'Copy', exact: true }).click();
  const field = page.locator('.inspector textarea');
  await field.fill('Native text');
  await field.press('Control+a');
  await field.press('Control+x');
  await expect(field).toHaveValue('');
  await field.press('Control+v');
  await expect(field).toHaveValue('Native text');
  await expect(blocks(page)).toHaveCount(2);
  await (await timelineAction(page, 'Paste at the playhead')).click();
  await expect(blocks(page)).toHaveCount(3);
  await expect(button(page, 'Play cue')).toBeEnabled();
});

test('fresh speech is reused offline after a cut and repeated paste', async ({ page, context }) => {
  const item = Object.values(demo.audio)[0]!;
  let requests = 0;
  await page.route('**/tts', async (route) => {
    requests++;
    await route.fulfill({
      json: { audioBase64: item.base64, mimeType: item.mimeType },
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  await studio(page);
  await button(page, '+ Cue at playhead').click();
  await page.getByLabel(/Cue text/).fill('Verse');
  await (await timelineAction(page, 'Render all cues')).click();
  await expect(button(page, 'Play cue')).toBeEnabled();
  await context.setOffline(true);
  await button(page, 'Cue actions').click();
  await page.getByRole('menuitem', { name: 'Cut', exact: true }).click();
  await expect(blocks(page)).toHaveCount(0);
  await (await timelineAction(page, 'Paste at the playhead')).click();
  await (await timelineAction(page, 'Paste at the playhead')).click();
  await expect(blocks(page)).toHaveCount(2);
  await button(page, 'Play cue').click();
  await (await timelineAction(page, 'Render all cues')).click();
  await expect(page.locator('.notice')).toContainText('All cues already have audio');
  expect(requests).toBe(1);
});

test('a rejected duplicate at the last beat preserves selection, history and clipboard', async ({
  page,
}) => {
  await studio(page);
  const project = structuredClone(demo.project);
  const section = project.song.sections[0]!;
  section.bars = 1;
  project.song.sections = [section];
  project.song.cues = project.song.cues.map((cue, index) => ({
    ...cue,
    sectionId: section.id,
    bar: 1,
    beat: index ? 4 : 1,
  }));
  await page.locator('input[type=file]').setInputFiles({
    name: 'last.mcue',
    mimeType: 'application/zip',
    buffer: Buffer.from(buildMcue(project, demo.audio)),
  });
  await blocks(page).first().click();
  await button(page, 'Cue actions').click();
  await page.getByRole('menuitem', { name: 'Copy', exact: true }).click();
  await blocks(page)
    .last()
    .click({ modifiers: ['Shift'] });
  await action(page, 'Duplicate').click();
  await expect(page.locator('.notice.err')).toContainText('do not fit');
  await expect(selected(page)).toHaveCount(2);
  await expect(button(page, 'Undo')).toBeDisabled();
  await (await timelineAction(page, 'Paste at the playhead')).click();
  await expect(blocks(page)).toHaveCount(3);
  await expect(selected(page).locator('.cue-block-text')).toHaveText([project.song.cues[0]!.text]);
});

test('@mobile selection controls fit a 320px screen and the empty lane clears selection', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await mixedSong(page);
  if (await page.locator('.responsive-actions').count()) {
    await openTools(page);
    await page
      .locator('.tools-panel')
      .getByRole('button', { name: 'Select cues', exact: true })
      .click();
    const bar = page.locator('.responsive-actions.selection-mode');
    await expect(bar.locator('.selection-count')).toHaveText('0 selected');
    await expect(bar.getByRole('button', { name: 'Done', exact: true })).toBeVisible();
    await bar.locator('[data-actions="more"]').click();
    await page.getByRole('menuitem', { name: 'Select all cues' }).click();
    await expect(selected(page)).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await page.locator('.cue-lane').click({ position: { x: 5, y: 60 } });
    await expect(selected(page)).toHaveCount(0);
    await expect(bar.locator('.selection-count')).toHaveText('0 selected');
    return;
  }
  await action(page, 'Select cues').click();
  await button(page, '0 selected · Cue actions').click();
  await page.getByRole('menuitem', { name: 'Select all cues' }).click();
  await expect(selected(page)).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.locator('.cue-lane').click({ position: { x: 5, y: 60 } });
  await expect(selected(page)).toHaveCount(0);
});
