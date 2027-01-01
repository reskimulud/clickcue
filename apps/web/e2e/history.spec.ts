import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { buildMcue, parseMcue } from '../src/lib/mcue';
import {
  timelineAction,
  fileAction,
  test,
  expect,
  studio,
  button,
  enterLive,
  demo,
  demoFile,
  addTracks,
  addAction,
  ensureInspector,
  setLocale,
  openTools,
  closeTools,
} from './fixtures';

test('@smoke @mobile restore a deleted section with cues, selection and rendered audio', async ({
  page,
}) => {
  await studio(page);
  const project = structuredClone(demo.project);
  Object.assign(project.song.sections[1]!, { bpm: 90, beatsPerBar: 6, beatUnit: 8 });
  await page.locator('input[type=file]').setInputFiles({
    name: 'mixed-tempo.mcue',
    mimeType: 'application/zip',
    buffer: Buffer.from(buildMcue(project, demo.audio)),
  });
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await expect(button(page, 'Undo')).toBeDisabled();
  await expect(button(page, 'Redo')).toBeDisabled();
  const cue = page.locator('.cue-block').first();
  await cue.click();
  await ensureInspector(page);
  const text = page.getByLabel(/Cue text/);
  const original = await text.inputValue();
  await text.fill('New announcement');
  await expect(button(page, 'Play cue')).toBeDisabled();
  await button(page, 'Undo').click();
  await expect(text).toHaveValue(original);
  await expect(button(page, 'Play cue')).toBeEnabled();
  await button(page, 'Redo').click();
  await expect(button(page, 'Play cue')).toBeDisabled();
  await button(page, 'Undo').click();

  const left = await cue.evaluate((el) => parseFloat(el.style.left));
  await page.locator('.arrange-ruler').click({ position: { x: left + 1, y: 10 } });
  await ensureInspector(page);
  const name = await page.getByLabel('Section name').inputValue();
  page.once('dialog', (d) => d.accept());
  await button(page, 'Section actions').click();
  await page.getByRole('menuitem', { name: 'Delete section' }).click();
  await expect(page.locator('.cue-block')).not.toHaveCount(2);
  await button(page, 'Undo').click();
  await expect(page.getByLabel('Section name')).toHaveValue(name);
  await expect(page.locator('.cue-block')).toHaveCount(2);
  const download = page.waitForEvent('download');
  await fileAction(page, 'Save .mcue');
  const saved = parseMcue(await readFile(await (await download).path()));
  expect(saved.project.song).toEqual(project.song);
  expect(saved.audio).toEqual(demo.audio);
});

test('group typing, respect native undo and keep shortcuts isolated from Live Mode', async ({
  page,
}) => {
  await studio(page);
  const title = page.getByLabel('Song title');
  await button(page, '+ Section').click();
  await title.press('End');
  await title.pressSequentially(' Finale');
  await title.press('Control+z');
  await expect(title).toHaveValue('New Song');
  await expect(page.locator('.ruler-section-name')).toHaveCount(2);
  await title.press('Control+Shift+z');
  await expect(title).toHaveValue('New Song Finale');
  await title.press('Tab');
  await page.keyboard.press('Control+z');
  await expect(title).toHaveValue('New Song');
  await page.keyboard.press('Control+y');
  await expect(title).toHaveValue('New Song Finale');
  await page.keyboard.press('Meta+z');
  await expect(title).toHaveValue('New Song');
  await page.keyboard.press('Meta+Shift+z');
  await expect(title).toHaveValue('New Song Finale');
  await enterLive(page);
  await page.keyboard.press('Control+z');
  await page.getByRole('tab', { name: 'Editor' }).click();
  await expect(title).toHaveValue('New Song Finale');
  await button(page, 'Undo').click();
  await button(page, 'Increase BPM').click();
  await expect(button(page, 'Redo')).toBeDisabled();
});

test('@mobile bilingual controls and undo during playback preserve session settings', async ({
  page,
}, info) => {
  await studio(page);
  await addAction(page, '+ Section');
  const mute = page.locator('.track-head-click .mute-btn');
  await mute.click();
  if (await page.locator('[data-panel-action="tools"]').count()) await openTools(page);
  const zoom = page.getByLabel('Timeline zoom');
  await zoom.press('End');
  if (await page.locator('.tools-panel').count()) await closeTools(page);
  await button(page, 'Play').click();
  await expect(button(page, 'Stop')).toBeVisible();
  await setLocale(page, 'id');
  const undo = button(page, 'Urungkan');
  if (info.project.use.hasTouch) await undo.tap();
  else await undo.click();
  await expect(page.locator('.ruler-section-name')).toHaveCount(1);
  await expect(undo).toBeDisabled();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  if (await page.locator('[data-panel-action="tools"]').count()) await openTools(page);
  await expect(page.getByLabel('Zoom timeline')).toHaveValue('160');
  await expect(button(page, 'Putar')).toBeVisible();
  await button(page, 'Ulangi').click();
  await expect(page.locator('.ruler-section-name')).toHaveCount(2);
});

test('one continuous cue drag, a cancelled drag and a section reorder', async ({ page }) => {
  await studio(page);
  await button(page, '+ Cue at playhead').click();
  const cue = page.locator('.cue-block');
  await cue.evaluate((el) =>
    el.addEventListener('pointerdown', (event) => {
      el.setAttribute('data-test-pointer', String((event as PointerEvent).pointerId));
    }),
  );
  const box = (await cue.boundingBox())!;
  await page.mouse.move(box.x + 3, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 83, box.y + 10, { steps: 15 });
  await page.mouse.up();
  const meta = page.locator('.cue-block-meta');
  await expect(meta).toHaveText('2.1');
  await button(page, 'Undo').click();
  await expect(meta).toHaveText('1.1');
  await page.mouse.move(box.x + 3, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 63, box.y + 10, { steps: 8 });
  await expect(meta).toHaveText('1.4');
  const pointerId = await cue.evaluate((el) => Number(el.getAttribute('data-test-pointer')));
  await cue.dispatchEvent('pointercancel', { pointerId });
  await page.mouse.up();
  await expect(meta).toHaveText('1.1');
  await button(page, 'Redo').click();
  await expect(meta).toHaveText('2.1');
  await button(page, '+ Section').click();
  await button(page, 'Section actions').click();
  await page.getByRole('menuitem', { name: 'Duplicate section' }).click();
  await page.locator('.arrange-toggle').click();
  const handles = page.getByLabel('Drag to reorder');
  await handles.nth(2).dragTo(handles.first(), { targetPosition: { x: 5, y: 1 } });
  const names = page.locator('.ruler-section-name');
  await expect(names.first()).toContainText('Copy of Section 2');
  await button(page, 'Undo').click();
  await expect(names.last()).toContainText('Copy of Section 2');
  await button(page, 'Undo').click();
  await expect(names).toHaveCount(2);
});

test('undo reference drag and mixer gestures, then restore disconnected metadata only', async ({
  page,
}) => {
  await studio(page);
  await addTracks(page, 1);
  const block = page.locator('.ref-block');
  const rect = (await block.boundingBox())!;
  await page.mouse.move(rect.x + 5, rect.y + 10);
  await page.mouse.down();
  await page.mouse.move(rect.x + 85, rect.y + 10, { steps: 12 });
  await page.mouse.up();
  await expect(block).toHaveCSS('left', '80px');
  await button(page, 'Undo').click();
  await expect(block).toHaveCSS('left', '0px');
  const gain = page.locator('.ref-track-head .track-gain');
  const initial = await gain.inputValue();
  const slider = (await gain.boundingBox())!;
  await page.mouse.move(slider.x + 4, slider.y + slider.height / 2);
  await page.mouse.down();
  await page.mouse.move(slider.x + slider.width - 5, slider.y + slider.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(gain).not.toHaveValue(initial);
  await button(page, 'Undo').click();
  await expect(gain).toHaveValue(initial);
  page.once('dialog', (d) => d.accept());
  await button(page, 'Delete').click();
  await expect(block).toHaveCount(0);
  await button(page, 'Undo').click();
  await expect(button(page, 'Connect file')).toBeEnabled();
  await expect(gain).toHaveValue(initial);
  await button(page, 'Redo').click();
  await expect(gain).toHaveCount(0);
});

test('a failed import keeps history, successful replacement and reload start fresh', async ({
  page,
}) => {
  await studio(page);
  await button(page, '+ Section').click();
  const input = page.locator('input[type=file]');
  await input.setInputFiles({
    name: 'bad.mcue',
    mimeType: 'application/zip',
    buffer: Buffer.from('bad'),
  });
  await expect(page.locator('.notice.err')).toBeVisible();
  await button(page, 'Undo').click();
  await expect(button(page, 'Redo')).toBeEnabled();
  await input.setInputFiles(demoFile);
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await expect(button(page, 'Redo')).toBeDisabled();
  await page.getByLabel('Song title').fill('Draft');
  page.once('dialog', (d) => d.accept());
  await fileAction(page, 'New');
  await expect(button(page, 'Undo')).toBeDisabled();
  const title = page.getByLabel('Song title');
  await title.fill('Keep this');
  await title.blur();
  await title.fill('Discard this');
  await button(page, 'Undo').click();
  await expect(title).toHaveValue('Keep this');
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<string>((resolve) => {
            const open = indexedDB.open('clickcue');
            open.onsuccess = () => {
              const db = open.result;
              const current = db.transaction('kv').objectStore('kv').get('current');
              current.onsuccess = () => resolve(current.result?.song.title);
              db.close();
            };
          }),
      ),
    )
    .toBe('Keep this');
  await page.reload();
  await expect(title).toHaveValue('Keep this');
  await expect(button(page, 'Undo')).toBeDisabled();
  await expect(button(page, 'Redo')).toBeDisabled();
});

async function delaySpeech(page: Page) {
  const item = Object.values(demo.audio)[0]!;
  const requests: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/tts', async (route) => {
    requests.push(route.request().postDataJSON().text);
    await gate;
    await route.fulfill({
      json: { audioBase64: item.base64, mimeType: item.mimeType },
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  return { requests, release };
}

test('late Render all cannot overwrite edits and undo never generates speech', async ({ page }) => {
  const { requests, release } = await delaySpeech(page);
  await studio(page);
  await button(page, '+ Cue at playhead').click();
  const text = page.getByLabel(/Cue text/);
  await text.fill('Start');
  await (await timelineAction(page, 'Render all cues')).click();
  await expect.poll(() => requests.length).toBe(1);
  await expect(page.locator('.transport-status')).toContainText('Rendering');
  await button(page, 'File').click();
  await expect(button(page, 'Open .mcue')).toBeDisabled();
  await expect(button(page, 'Save .mcue')).toBeDisabled();
  await page.keyboard.press('Escape');
  await text.fill('Finish');
  release();
  await expect(await timelineAction(page, 'Render all cues')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(text).toHaveValue('Finish');
  await expect(button(page, 'Play cue')).toBeDisabled();
  await button(page, 'Undo').click();
  await expect(text).toHaveValue('Start');
  await expect(button(page, 'Play cue')).toBeEnabled();
  await button(page, 'Redo').click();
  await expect(button(page, 'Play cue')).toBeDisabled();
  expect(requests).toEqual(['Start']);
});

test('undo during bulk generation invalidates late results and stops the remaining queue', async ({
  page,
}) => {
  const { requests, release } = await delaySpeech(page);
  await studio(page);
  for (const phrase of ['First', 'Second']) {
    await button(page, '+ Cue at playhead').click();
    await page.getByLabel(/Cue text/).fill(phrase);
  }
  await (await timelineAction(page, 'Render all cues')).click();
  await expect.poll(() => requests.length).toBe(1);
  await button(page, 'Undo').click();
  release();
  await expect(await timelineAction(page, 'Render all cues')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel(/Cue text/)).toHaveValue('');
  await expect(page.locator('.cue-block.pending')).toHaveCount(2);
  await button(page, 'Redo').click();
  await expect(page.getByLabel(/Cue text/)).toHaveValue('Second');
  expect(requests).toEqual(['First']);
});
