import {
  test,
  expect,
  button,
  demoFile,
  enterLive,
  enterEditor,
  openDemo,
  studio,
  timelineAction,
} from './fixtures';

for (const [width, height] of [
  [1200, 720],
  [1280, 720],
  [1366, 768],
  [1920, 1080],
]) {
  test(`selection keeps playback and timeline in place at ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await studio(page);
    const toolbar = page.locator('.transport');
    const position = () =>
      toolbar.evaluate((bar) => {
        const play = bar.querySelector('.playback-controls button')!.getBoundingClientRect();
        return [
          play.x,
          play.y,
          document.querySelector('.arrange-scroll')!.getBoundingClientRect().top,
        ];
      });
    await page.evaluate(() => document.fonts.ready);
    const initial = await position();
    expect((await toolbar.boundingBox())!.height).toBeLessThanOrEqual(52);
    await page.locator('input[type=file]').setInputFiles(demoFile);
    const cues = page.locator('.cue-block');
    await expect(cues).toHaveCount(2);
    for (const locale of ['en', 'id']) {
      await page.locator('.studio-header select').selectOption(locale);
      const normal = await position();
      if (locale === 'en') expect(normal).toEqual(initial);
      await expect(page.locator('.cue-actions')).toHaveCount(0);
      await cues.first().click();
      await expect(toolbar.locator('.creation')).toBeVisible();
      await expect(toolbar.locator('[data-actions=cue]')).toBeVisible();
      expect(await position()).toEqual(normal);
      await cues.last().click({ modifiers: ['Shift'] });
      await expect(toolbar.locator('.cue-actions button')).toHaveCount(5);
      await expect(page.locator('.cue-group-info button')).toHaveCount(0);
      await expect(toolbar.locator('.cue-actions')).toBeVisible();
      expect(await position()).toEqual(normal);
      expect(await toolbar.evaluate((bar) => bar.scrollWidth <= bar.clientWidth)).toBe(true);
      await toolbar.locator('.cue-actions button').first().click();
      await expect(cues).toHaveCount(0);
      await expect(toolbar.locator('[data-actions=timeline]')).toBeFocused();
      expect(await position()).toEqual(normal);
      await toolbar.locator('[data-actions=timeline]').click();
      await page
        .getByRole('menuitem', {
          name: locale === 'en' ? 'Paste at the playhead' : 'Tempel di posisi playhead',
        })
        .click();
      await expect(cues).toHaveCount(2);
      await toolbar.locator('.cue-clear').click();
      await toolbar.locator('.cue-toolbar [aria-pressed]').click();
      await expect(toolbar.locator('.cue-count')).toContainText('0');
      expect(await position()).toEqual(normal);
      await button(page, locale === 'en' ? 'Done' : 'Selesai').click();
    }
  });
}

test('@mobile File handles cancel and same-file reopen, and title edits stay grouped', async ({
  page,
}) => {
  await openDemo(page);
  const compact = page.locator('.compact-title-btn');
  if (await compact.isVisible().catch(() => false)) {
    const titleButton = compact;
    await titleButton.click();
    const title = page.getByLabel('Song title');
    const original = await title.inputValue();
    await title.fill('x'.repeat(119));
    await title.pressSequentially('??');
    await title.press('Enter');
    await expect(title).toHaveValue('x'.repeat(119) + '?');
    await title.press('Tab');
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
    await expect(titleButton).toBeFocused();
    await page.keyboard.press('Control+z');
    await expect(page.locator('.compact-title-text')).toHaveText(original);
    await page.keyboard.press('Control+Shift+z');
    await expect(page.locator('.compact-title-text')).toHaveText('x'.repeat(119) + '?');
    async function pick(files: string | string[]) {
      await titleButton.click();
      const picker = page.waitForEvent('filechooser');
      await page.getByRole('dialog').getByRole('button', { name: 'Open .mcue' }).click();
      await (await picker).setFiles(files);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(titleButton).toBeFocused();
    }
    await pick([]);
    await expect(page.locator('.compact-title-text')).toHaveText('x'.repeat(119) + '?');
    await pick(demoFile);
    await expect(page.locator('.compact-title-text')).toHaveText(original);
    await titleButton.click();
    await page.getByLabel('Song title').fill('Again');
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
    await pick(demoFile);
    await expect(page.locator('.compact-title-text')).toHaveText(original);
    return;
  }
  const title = page.getByLabel('Song title');
  const original = await title.inputValue();
  await title.fill('x'.repeat(119));
  await title.pressSequentially('??');
  await title.press('Enter');
  await expect(title).toHaveValue('x'.repeat(119) + '?');
  await title.press('Tab');
  const song = button(page, 'Song actions');
  await expect(song).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect(title).toHaveValue(original);
  await page.keyboard.press('Control+Shift+z');
  await song.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Sections 3 · 0:24 · Cues 2');
  await page.keyboard.press('Escape');
  await expect(song).toBeFocused();
  const file = button(page, 'File');
  async function pick(files: string | string[]) {
    await file.press('Enter');
    await expect(button(page, 'New')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    const picker = page.waitForEvent('filechooser');
    await page.keyboard.press('Enter');
    await (await picker).setFiles(files);
    await expect(file).toBeFocused();
  }
  await pick([]);
  await expect(title).toHaveValue('x'.repeat(119) + '?');
  await pick(demoFile);
  await expect(title).toHaveValue(original);
  await title.fill('Again');
  await pick(demoFile);
  await expect(title).toHaveValue(original);
});

test('@mobile closing Inspector survives selection and Live, cue menu restores focus after Cut', async ({
  page,
}) => {
  await openDemo(page);
  const compact = page.locator('.compact-title-btn');
  const inspector = page.locator('.inspector');
  if (await compact.isVisible().catch(() => false)) {
    const action = page.locator('[data-panel-action="inspector"]');
    await expect(inspector).toBeHidden();
    await page.locator('.cue-block').first().click();
    await expect(inspector).toBeHidden();
    await expect(action).toHaveClass(/has-selection/);
    await enterLive(page);
    await expect(button(page, 'File')).toHaveCount(0);
    await enterEditor(page);
    await expect(inspector).toBeHidden();
    await action.click();
    await expect(page.getByLabel(/Cue text/)).toBeVisible();
    await button(page, 'Cue actions').press('Enter');
    await page.getByRole('menuitem', { name: 'Cut' }).press('Enter');
    await expect(page.locator('[data-panel-action="inspector"]')).toBeFocused();
    await (await timelineAction(page, 'Paste at the playhead')).click();
    await expect(page.locator('.cue-block')).toHaveCount(2);
    return;
  }
  const toggle = button(page, 'Project inspector');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.locator('.cue-block').first().click();
  await expect(inspector).toBeHidden();
  await enterLive(page);
  await expect(button(page, 'File')).toHaveCount(0);
  await enterEditor(page);
  await expect(inspector).toBeHidden();
  await toggle.click();
  await expect(page.getByLabel(/Cue text/)).toBeVisible();
  await button(page, 'Cue actions').press('Enter');
  await page.getByRole('menuitem', { name: 'Cut' }).press('Enter');
  await expect(button(page, 'Timeline actions')).toBeFocused();
  await (await timelineAction(page, 'Paste at the playhead')).click();
  await expect(page.locator('.cue-block')).toHaveCount(2);
});
