import {
  test,
  expect,
  button,
  openDemo,
  studio,
  addTracks,
  demo,
  pick,
  pulse,
  setLocale,
} from './fixtures';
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
      const header = (await page.locator('.studio-header').boundingBox())!;
      const toolbar = (await page.locator('.transport').boundingBox())!;
      expect(header.height).toBe(62);
      expect(toolbar.height).toBe(52);
      expect(rect.y).toBe(header.height + toolbar.height);
      expect(rect.y + rect.height).toBe(height);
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

test('desktop controls leave space around playback, mixer meters and reference actions', async ({
  page,
}) => {
  await studio(page);
  const add = page.locator('.track-heads .ref-add-btn');
  await expect(add).toHaveAccessibleName('+ Add reference');
  await expect(page.locator('.ref-group-head button')).toHaveCount(0);
  const undo = button(page, 'Undo');
  await expect(undo).toBeDisabled();
  await expect(undo).toHaveCSS('color', 'rgb(148, 163, 184)');
  await expect(undo).toHaveCSS('opacity', '1');
  const fileName = 'clickcue-stage-drums-alternate-reference-recording-2027.wav';
  await pick(page, '+ Add reference', {
    buffer: pulse(0).buffer,
    name: fileName,
    mimeType: 'audio/wav',
  });
  await expect(page.locator('.ref-block canvas')).toHaveCount(1);
  const refName = page.locator('.ref-file-name-text');
  await expect(refName).toHaveText(fileName);
  await expect(refName).toHaveAttribute('title', fileName);
  expect(
    await refName.evaluate((el) => {
      const style = getComputedStyle(el);
      const card = el.closest('.ref-file-card')!;
      return {
        lines: [style.whiteSpace, style.overflow, style.textOverflow],
        fits: el.getBoundingClientRect().right <= card.getBoundingClientRect().right,
      };
    }),
  ).toEqual({ lines: ['nowrap', 'hidden', 'ellipsis'], fits: true });
  await expect(page.locator('.studio-header .lang-toggle')).toHaveClass(/\bcompact\b/);
  await expect(page.locator('.studio-header .lang-toggle > span')).toBeHidden();
  await expect(page.locator('.studio-tabs button').first()).toHaveCSS('height', '32px');
  await expect(page.locator('.song-title input')).toHaveCSS('height', '40px');
  await expect(page.locator('.studio-help')).toHaveCSS('height', '34px');
  await expect(page.locator('.transport .file-menu')).toHaveCSS('height', '34px');
  await expect(page.locator('.transport .playback-controls .primary')).toHaveCSS('height', '38px');
  await expect(page.locator('.transport .creation')).toHaveCSS('gap', '8px');

  const channels = page.locator('.track-heads .track-head-mix');
  await expect(channels).toHaveCount(3);
  await expect(channels.locator('.track-gain-value')).toHaveCount(0);
  for (const channel of await channels.all()) {
    const row = (await channel.boundingBox())!;
    const label = (await channel.locator('.track-label').boundingBox())!;
    const mute = channel.locator('.mute-btn');
    await expect(mute.locator('svg')).toBeVisible();
    const speaker = (await mute.boundingBox())!;
    const slider = (await channel.locator('.track-gain').boundingBox())!;
    const meter = (await channel.locator('.meter-horizontal').boundingBox())!;
    expect(row.height).toBe(80);
    expect(speaker.y - label.y - label.height).toBeGreaterThanOrEqual(6);
    expect(slider.x - speaker.x - speaker.width).toBeGreaterThanOrEqual(10);
    expect(meter.y).toBeGreaterThan(slider.y + slider.height);
    expect(row.y + row.height - meter.y - meter.height).toBeGreaterThanOrEqual(6);
  }
  for (const locale of ['en', 'id']) {
    await setLocale(page, locale);
    await expect(add).toHaveAccessibleName(
      locale === 'en' ? '+ Add reference' : '+ Tambah referensi',
    );
    const list = (await page.locator('.ref-heads-scroll').boundingBox())!;
    const action = (await add.boundingBox())!;
    expect(action.y).toBe(list.y + list.height + 8);
    expect(action.width).toBe(list.width - 16);
    expect(action.height).toBe(30);
    for (const selector of ['.ref-file-actions', '.offset-row']) {
      const group = page.locator(selector);
      const controls = group.locator('.btn, .offset-input-wrap');
      await expect(controls).toHaveCount(selector === '.offset-row' ? 4 : 2);
      for (const control of await controls.all()) {
        await expect(control).toHaveCSS('height', '34px');
        await expect(control).toHaveCSS('border-radius', '7px');
      }
      expect(await group.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
  }
  await expect(page.locator('.ref-file-actions .btn.danger')).toBeVisible();
  const offset = page.locator('.offset-row input');
  await page.locator('.offset-row button').first().press('Enter');
  await expect(offset).toHaveValue('-0,01');
  await offset.fill('tidak valid');
  await offset.press('Enter');
  await expect(offset).toHaveValue('-0,01');
  await offset.fill('0,25');
  await offset.press('Enter');
  await expect(offset).toHaveValue('0,25');
  await setLocale(page, 'en');
  await expect(offset).toHaveValue('0.25');
  await offset.fill('9999');
  await offset.press('Enter');
  await expect(offset).toHaveValue('3600');
});

test.describe('wide touch screens', () => {
  test.use({ hasTouch: true, viewport: { width: 1440, height: 900 } });
  test('header, toolbar, mixer and reference actions retain touch targets', async ({ page }) => {
    await studio(page);
    await addTracks(page, 1);
    for (const selector of [
      '.studio-tabs button',
      '.transport .file-menu',
      '.track-heads .mute-btn',
      '.ref-add-btn',
      '.ref-file-actions button',
      '.offset-row button',
    ]) {
      const box = (await page.locator(selector).first().boundingBox())!;
      expect(box.height, selector).toBeGreaterThanOrEqual(44);
      expect(box.width, selector).toBeGreaterThanOrEqual(44);
    }
  });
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
  const add = page.locator('.track-heads .ref-add-btn');
  await expect(add).toHaveAccessibleName('+ Add reference');
  await expect(page.locator('.ref-group-head button')).toHaveCount(0);
  await page.locator('.arrange-panel').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(add).toBeInViewport({ ratio: 1 });
  const beforeScroll = await add.boundingBox();
  const lane = page.locator('.ref-lane');
  const head = page.locator('.ref-track-head');
  const top = async (index: number) =>
    Math.abs((await lane.nth(index).boundingBox())!.y - (await head.nth(index).boundingBox())!.y);
  expect(await top(0)).toBeLessThan(1);
  await page.locator('.ref-lanes-scroll').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect.poll(() => top(4)).toBeLessThan(1);
  await expect(head.last()).toBeInViewport();
  await expect(lane.last()).toBeInViewport();
  expect(await add.boundingBox()).toEqual(beforeScroll);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(550);
});
