import { AxeBuilder } from '@axe-core/playwright';
import { buildMcue } from '../src/lib/mcue';
import {
  test,
  expect,
  demo,
  button,
  enterLive,
  observeMix,
  openDemo,
  pick,
  pulse,
  studio,
} from './fixtures';

test('@mobile @a11y corrupt cue offers explicit, temporary click playback in both languages', async ({
  page,
}, info) => {
  const mix = await observeMix(page);
  await studio(page);
  const broken = Object.fromEntries(
    Object.keys(demo.audio).map((key) => [key, { mimeType: 'audio/mpeg', base64: 'AQID' }]),
  );
  await page.locator('input[type=file]').setInputFiles({
    name: 'test.mcue',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(buildMcue(demo.project, broken)),
  });
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await button(page, 'Play').click();
  const warning = page.locator('.playback-notice');
  await expect(warning).toContainText(/Cannot play the cue in .+, bar \d+, beat \d+/);
  expect(await mix()).toEqual([]);
  await button(page, 'Try again').press('Enter');
  await expect(warning).toBeVisible();
  await page.locator('.lang-toggle select').selectOption('id');
  await expect(warning).toContainText('gagal diputar');
  await expect(button(page, 'Coba lagi')).toBeVisible();
  const issues = await new AxeBuilder({ page })
    .include('.playback-notice')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(issues.violations.map((v) => v.id)).toEqual([]);
  expect(await warning.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const click = button(page, 'Putar click saja');
  if (info.project.use.hasTouch) await click.tap();
  else await click.press('Enter');
  await expect(page.getByText('Hanya click', { exact: true })).toBeVisible();
  await expect.poll(mix).toEqual([100, 85, 100]);
  await button(page, 'Stop').click();
  await page.locator('.lang-toggle select').selectOption('en');
  await button(page, 'Play').click();
  await expect(warning).toBeVisible();
});

test('@mobile unreadable local file shows a track number and respects click mute', async ({
  page,
}) => {
  await studio(page);
  await pick(page, '+ Add reference', { ...pulse(1), buffer: Buffer.from('invalid') });
  await expect(page.locator('.ref-track-head')).toHaveCount(1);
  await page.locator('.mute-btn').first().click();
  await button(page, 'Play').click();
  const alert = page.locator('.playback-notice');
  await expect(alert).toContainText('Cannot read reference track 1');
  await expect(alert).not.toContainText('pulse');
  await expect(button(page, 'Play click only')).toHaveCount(0);
  await page.locator('.mute-btn').first().click();
  await button(page, 'Play click only').click();
  await expect(page.getByText('Click only', { exact: true })).toBeVisible();
  await button(page, 'Stop').click();
});

test('@mobile interruption during count-in waits for the performer and retains the section', async ({
  page,
}) => {
  const mix = await observeMix(page);
  await page.addInitScript(() => {
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () {
      Object.assign(window, { interrupt: () => this.suspend() });
      return resume.call(this);
    };
  });
  await openDemo(page);
  await enterLive(page);
  await page.locator('.live-chip').nth(1).click();
  await button(page, 'Start').click();
  await expect(page.locator('.count-in')).toBeVisible();
  await page.evaluate('window.interrupt()');
  await expect(page.locator('.playback-notice')).toContainText('interrupted');
  await expect.poll(mix).toEqual([]);
  await expect(page.locator('.live-section-name')).toHaveText('Verse');
  await expect(button(page, 'Play click only')).toHaveCount(0);
  await button(page, 'Try again').click();
  await expect(page.locator('.count-in')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(mix).toEqual([]);
});

test('@mobile resume rejection is actionable without showing browser errors', async ({ page }) => {
  await page.addInitScript(() => {
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () {
      AudioContext.prototype.resume = resume;
      return Promise.reject(new Error('private'));
    };
  });
  await studio(page);
  await button(page, 'Play').click();
  await expect(page.locator('.playback-notice')).toContainText('Audio could not start');
  await expect(page.locator('.playback-notice')).not.toContainText('private');
  await button(page, 'Try again').click();
  await expect(button(page, 'Stop')).toBeVisible();
  await expect(page.locator('.playback-notice')).toHaveCount(0);
});

for (const action of ['stop', 'restart', 'jump']) {
  for (const fail of [false, true]) {
    test('late decode after ' + action + ', failure=' + fail, async ({ page }) => {
      const mix = await observeMix(page);
      await page.addInitScript((fail) => {
        const decode = AudioContext.prototype.decodeAudioData;
        AudioContext.prototype.decodeAudioData = function () {
          AudioContext.prototype.decodeAudioData = decode;
          const buffer = this.createBuffer(1, 800, 8000);
          return new Promise<AudioBuffer>((resolve, reject) => {
            Object.assign(window, {
              releaseDecode: () => (fail ? reject(new Error('stale')) : resolve(buffer)),
            });
          });
        };
      }, fail);
      await openDemo(page);
      await enterLive(page);
      await button(page, 'Start').click();
      await expect(page.getByText('Preparing audio…')).toBeVisible();
      await page.waitForFunction('typeof window.releaseDecode === "function"');
      if (action === 'jump') await page.locator('.live-chip').nth(1).click();
      else await button(page, 'Stop').click();
      if (action === 'restart') await button(page, 'Start').click();
      if (action !== 'stop') await expect(page.getByText('Now playing')).toBeVisible();
      await page.evaluate('window.releaseDecode()');
      await page.evaluate(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
      );
      await expect(page.locator('.playback-notice')).toHaveCount(0);
      await expect(page.locator('.live-section-name')).toHaveText(
        action === 'jump' ? 'Verse' : 'Intro',
      );
      await expect.poll(mix).toEqual(action === 'stop' ? [] : [100, 85, 100]);
      await expect(
        page.getByText(action === 'stop' ? 'Ready to start' : 'Now playing'),
      ).toBeVisible();
    });
  }
}
