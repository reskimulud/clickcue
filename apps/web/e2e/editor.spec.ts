import { readFile } from 'node:fs/promises';
import { parseMcue } from '../src/lib/mcue';
import {
  timelineAction,
  fileAction,
  test,
  expect,
  studio,
  button,
  demo,
  enterLive,
  enterEditor,
  addAction,
  ensureInspector,
  openTools,
  closeTools,
} from './fixtures';

test('@smoke @mobile edit a section, seek and add a cue', async ({ page }) => {
  await studio(page);
  await addAction(page, '+ Section');
  await ensureInspector(page);
  await page.getByLabel('Section name').fill('Bridge');
  await page.locator('#section-bpm').fill('90');
  await page.getByLabel('Numerator').selectOption('3');
  await page.locator('#section-bars').fill('6');
  await expect(page.locator('.ruler-section-name').last()).toContainText('Bridge');
  await expect(page.locator('.transport-time')).toHaveText('0:00 / 0:28');
  await page.locator('.arrange-ruler').click({ position: { x: 80, y: 10 } });
  await expect(page.locator('.transport-time')).toHaveText('0:02 / 0:28');
  await addAction(page, '+ Cue at playhead');
  await expect(page.locator('.cue-block-meta')).toHaveText('2.1');
});

test('duplicate, drag to reorder, and delete a section', async ({ page }) => {
  await studio(page);
  await button(page, '+ Section').click();
  await button(page, 'Section actions').click();
  await page.getByRole('menuitem', { name: 'Duplicate section' }).click();
  const names = page.locator('.ruler-section-name');
  await expect(names).toHaveCount(3);
  await page.locator('.arrange-toggle').click();
  const handles = page.getByLabel('Drag to reorder');
  await handles.nth(2).dragTo(handles.first(), { targetPosition: { x: 5, y: 1 } });
  await expect(names.first()).toContainText('Copy of Section 2');
  await page.locator('.arrange-ruler').click({ position: { x: 8, y: 10 } });
  page.once('dialog', (d) => d.accept());
  await button(page, 'Section actions').click();
  await page.getByRole('menuitem', { name: 'Delete section' }).click();
  await expect(names).toHaveText(['1. Verse', '2. Section 2']);
});

test('generate and preview a cue, then reopen its embedded audio without TTS', async ({ page }) => {
  const audio = Object.values(demo.audio)[0]!;
  const requests: string[] = [];
  await page.route('**/tts', async (route) => {
    if (route.request().method() === 'POST') requests.push(route.request().postDataJSON().text);
    await route.fulfill({
      json: { audioBase64: audio.base64, mimeType: audio.mimeType },
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  await studio(page);
  const title = page.getByLabel('Song title');
  await title.fill('Practice');
  await button(page, '+ Cue at playhead').click();
  await page.getByLabel(/Cue text/).fill('Verse');
  const cue = page.locator('.cue-block');
  const box = await cue.boundingBox();
  if (!box) throw Error('Missing cue');
  await page.mouse.move(box.x + 4, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 84, box.y + 10, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator('.cue-block-meta')).toHaveText('2.1');
  await button(page, 'Generate').click();
  await expect(page.getByText('Audio ready', { exact: true })).toBeVisible();
  await button(page, 'Play cue').click();
  await expect(button(page, 'Playing…')).toBeVisible();
  const downloaded = page.waitForEvent('download');
  await fileAction(page, 'Save .mcue');
  const file = await downloaded;
  const buffer = await readFile(await file.path());
  const result = parseMcue(buffer);
  expect(result.project.song.title).toBe('Practice');
  expect(Object.values(result.audio)).toEqual([audio]);
  page.once('dialog', (d) => d.accept());
  await fileAction(page, 'New');
  await expect(title).toHaveValue('New Song');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: file.suggestedFilename(), buffer, mimeType: 'application/zip' });
  await expect(title).toHaveValue('Practice');
  await cue.click();
  await expect(button(page, 'Play cue')).toBeEnabled();
  await (await timelineAction(page, 'Render all cues')).click();
  await expect(page.getByRole('status')).toContainText('All cues already have audio');
  expect(requests).toEqual(['Verse']);
  await button(page, 'Cue actions').click();
  await page.getByRole('menuitem', { name: 'Delete selected cues' }).click();
  await expect(cue).toHaveCount(0);
});

test('reject invalid files and float the toast without moving the editor', async ({ page }) => {
  await studio(page);
  const timeline = page.locator('.arrange-grid');
  const before = await timeline.boundingBox();
  await page.locator('input[type=file]').setInputFiles({
    name: 'invalid.mcue',
    mimeType: 'application/zip',
    buffer: Buffer.from('broken'),
  });
  await expect(page.locator('.notice')).toBeVisible();
  expect(await timeline.boundingBox()).toEqual(before);
  await expect(page.getByLabel('Song title')).toHaveValue('New Song');
  await button(page, 'Close notification').click();
  await expect(page.locator('.notice')).toHaveCount(0);
});

test('show a useful error when voice generation is unavailable', async ({ page }) => {
  await page.route('**/tts', (r) => r.abort());
  await studio(page);
  await button(page, '+ Cue at playhead').click();
  await page.getByLabel(/Cue text/).fill('Chorus');
  await button(page, 'Generate').click();
  await expect(page.locator('.notice.err')).toBeVisible();
  await expect(button(page, 'Generate')).toBeEnabled();
  await enterLive(page);
  await expect(page.locator('.live-warning')).toContainText('have no audio');
});

test('@mobile preserve the selected section, zoom and mixer across Live Mode', async ({ page }) => {
  await studio(page);
  await addAction(page, '+ Section');
  await ensureInspector(page);
  await page.getByLabel('Section name').fill('Solo');
  await button(page, 'Increase BPM').click();
  await button(page, 'Decrease number of bars').click();
  if (await page.locator('[data-panel-action="tools"]').count()) await openTools(page);
  const zoom = page.getByLabel('Timeline zoom');
  await zoom.press('End');
  if (await page.locator('.tools-panel').count()) await closeTools(page);
  const mute = page.locator('.track-head-click .mute-btn');
  await mute.click();
  await enterLive(page);
  await enterEditor(page);
  await ensureInspector(page);
  await expect(page.getByLabel('Section name')).toHaveValue('Solo');
  await expect(page.locator('#section-bpm')).toHaveValue('121');
  await expect(page.locator('#section-bars')).toHaveValue('3');
  if (await page.locator('[data-panel-action="tools"]').count()) await openTools(page);
  await expect(page.getByLabel('Timeline zoom')).toHaveValue('160');
  if (await page.locator('.tools-panel').count()) await closeTools(page);
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  page.once('dialog', (d) => d.accept());
  await fileAction(page, 'New');
  await ensureInspector(page);
  await expect(mute).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByLabel('Section name')).toHaveCount(0);
  await expect(page.locator('.ruler-section-name')).toHaveCount(1);
});
