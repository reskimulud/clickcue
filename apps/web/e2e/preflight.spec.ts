import {
  fileAction,
  test,
  expect,
  button,
  openDemo,
  enterLive,
  studio,
  pick,
  pulse,
  demo,
  drums,
} from './fixtures';
import { buildMcue } from '../src/lib/mcue';
import { AxeBuilder } from '@axe-core/playwright';

test('@mobile @a11y preflight checks all audio silently and navigates to disconnected files', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    const notes: number[] = [];
    Object.assign(window, { notes });
    AudioBufferSourceNode.prototype.start = function (...args) {
      notes.push(1);
      start.apply(this, args);
    };
  });
  await openDemo(page);
  await enterLive(page);
  const panel = page.locator('.preflight');
  await expect(panel.locator('[data-check=context]')).toContainText('Unverified');
  await expect(panel.locator('[data-check=files]')).toContainText('Incomplete');
  await button(page, 'Check audio').press('Enter');
  await expect(panel.locator('[data-check=decode]')).toContainText('Ready');
  expect(await page.evaluate('window.notes.length')).toBe(0);
  const click = button(page, 'Rehearse with click only');
  if (info.project.use.hasTouch) await click.tap();
  else await click.press('Enter');
  await expect(page.getByText('Click only', { exact: true })).toBeVisible();
  await page.locator('.live-chip').nth(1).click();
  await expect(page.getByText('Click only', { exact: true })).toBeVisible();
  await button(page, 'Stop').click();
  expect(await page.evaluate('window.notes.length')).toBe(0);
  await page.locator('.live-warning button').click();
  await expect(button(page, 'Connect file')).toBeFocused();
  await pick(page, 'Connect file', drums);
  await expect(page.locator('.waveform-canvas')).toBeVisible();
  await enterLive(page);
  await page.locator('.lang-toggle select').selectOption('id');
  const check = button(page, 'Periksa audio');
  if (info.project.use.hasTouch) await check.tap();
  else await check.press('Enter');
  await expect(panel.locator('[data-check=decode]')).toContainText('Siap');
  await button(page, 'Periksa lagi').click();
  await expect(panel.locator('[data-check=files]')).toContainText('1/1');
  await panel.locator('.diagnostics summary').press('Space');
  await expect(panel.locator('.diagnostics dl')).toBeVisible();
  await expect(page.locator('.live-main')).toBeEnabled();
  const scan = await new AxeBuilder({ page })
    .include('.live')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(scan.violations.map((v) => v.id)).toEqual([]);
});

test('unreadable cue is regenerated only after the explicit repair action', async ({ page }) => {
  await studio(page);
  const [key, clip] = Object.entries(demo.audio)[0]!;
  await page.locator('input[type=file]').setInputFiles({
    name: 'broken.mcue',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(
      buildMcue(demo.project, { ...demo.audio, [key]: { ...clip, base64: 'AQID' } }),
    ),
  });
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await button(page, 'Project inspector').click();
  await expect(page.locator('.inspector')).toBeHidden();
  await enterLive(page);
  await button(page, 'Check audio').click();
  await expect(page.locator('[data-check=decode]')).toContainText('Failed');
  await page.locator('.live-warning.error button').click();
  const repair = button(page, 'Render again online');
  await expect(repair).toBeFocused();
  let posts = 0;
  await page.route('**/tts', (route) => {
    if (route.request().method() === 'POST') posts++;
    return route.fulfill({
      json: { audioBase64: clip.base64, mimeType: clip.mimeType },
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  await repair.click();
  await expect(button(page, 'Generate')).toBeEnabled();
  expect(posts).toBe(1);
  await enterLive(page);
  await button(page, 'Check audio').click();
  await expect(page.locator('[data-check=decode]')).toContainText('Ready');
  expect(posts).toBe(1);
});

test('missing cue, corrupt file and muted click guide focus to the correct controls', async ({
  page,
}) => {
  await studio(page);
  await button(page, '+ Cue at playhead').click();
  await page.getByLabel(/Cue text/).fill('Next');
  await enterLive(page);
  await page.locator('.live-warning button').click();
  await expect(button(page, 'Generate')).toBeFocused();
  await pick(page, '+ Add reference', { ...pulse(1), buffer: Buffer.from('broken') });
  await expect(page.locator('.ref-track-head')).toHaveCount(1);
  await page.locator('.track-head-click .mute-btn').click();
  await enterLive(page);
  await expect(button(page, 'Sound check')).toBeDisabled();
  await expect(button(page, 'Rehearse with click only')).toHaveCount(0);
  await button(page, 'Check audio').click();
  await expect(page.locator('[data-check=decode]')).toContainText('Failed');
  await page.locator('.live-warning').filter({ hasText: 'Track 1' }).locator('button').click();
  await expect(button(page, 'Change file')).toBeFocused();
  await enterLive(page);
  await button(page, 'Adjust click').click();
  await expect(page.locator('.track-head-click .mute-btn')).toBeFocused();
});

test('sound check stops on Escape, transport start and mode exit', async ({ page }) => {
  await page.addInitScript(() => {
    const contexts = new Set<AudioContext>();
    const create = AudioContext.prototype.createStereoPanner;
    AudioContext.prototype.createStereoPanner = function () {
      contexts.add(this);
      return create.call(this);
    };
    Object.assign(window, {
      activeChecks: () => [...contexts].filter((c) => c.state === 'running').length,
    });
  });
  await studio(page);
  await enterLive(page);
  const active = () => page.evaluate('window.activeChecks()');
  await button(page, 'Sound check').click();
  await expect.poll(active).toBe(1);
  await page.keyboard.press('Escape');
  await expect.poll(active).toBe(0);
  await button(page, 'Sound check').click();
  await button(page, 'Start').click();
  await expect.poll(active).toBe(0);
  await expect(button(page, 'Sound check')).toBeDisabled();
  await button(page, 'Stop').click();
  await button(page, 'Sound check').click();
  await expect.poll(active).toBe(1);
  await page.getByRole('tab', { name: 'Editor' }).click();
  await expect.poll(active).toBe(0);
  await enterLive(page);
  await button(page, 'Sound check').click();
  await expect(page.locator('.check-result').filter({ hasText: 'Test finished' })).toBeVisible();
  await expect.poll(active).toBe(0);
});

test('interrupted click rehearsal waits for a deliberate restart and keeps voice silent', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const resume = AudioContext.prototype.resume;
    const start = AudioBufferSourceNode.prototype.start;
    let buffers = 0;
    AudioContext.prototype.resume = function () {
      Object.assign(window, { interrupt: () => this.suspend(), buffers: () => buffers });
      return resume.call(this);
    };
    AudioBufferSourceNode.prototype.start = function (...args) {
      buffers++;
      start.apply(this, args);
    };
  });
  await openDemo(page);
  await enterLive(page);
  await page.locator('.live-options input').first().uncheck();
  await button(page, 'Rehearse with click only').click();
  await expect(page.getByText('Click only', { exact: true })).toBeVisible();
  await page.evaluate('window.interrupt()');
  const restart = button(page, 'Restart this section');
  await expect(restart).toBeVisible();
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('online'));
  });
  await expect(restart).toBeVisible();
  await expect(button(page, 'Stop')).toHaveCount(0);
  await restart.click();
  await expect(page.getByText('Click only', { exact: true })).toBeVisible();
  await expect(page.locator('.count-in')).toHaveCount(0);
  expect(await page.evaluate('window.buffers()')).toBe(0);
  await button(page, 'Stop').click();
  await button(page, 'Start').click();
  await expect(page.getByText('Now playing', { exact: true })).toBeVisible();
  await button(page, 'Stop').click();
});

test('a late check cannot overwrite playback or a different project', async ({ page }) => {
  await page.addInitScript(() => {
    const decode = AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData = async function (bytes) {
      AudioContext.prototype.decodeAudioData = decode;
      await new Promise<void>((resolve) => Object.assign(window, { finishCheck: resolve }));
      throw new Error('obsolete ' + bytes.byteLength);
    };
  });
  await openDemo(page);
  await enterLive(page);
  await button(page, 'Check audio').click();
  await page.waitForFunction('typeof window.finishCheck==="function"');
  await button(page, 'Start').click();
  await expect(page.getByText('Now playing', { exact: true })).toBeVisible();
  await button(page, 'Stop').click();
  await page.getByRole('tab', { name: 'Editor' }).click();
  page.once('dialog', (d) => d.accept());
  await fileAction(page, 'New');
  await page.evaluate('window.finishCheck()');
  await enterLive(page);
  await expect(page.locator('[data-check=decode]')).toContainText('Not needed');
  await expect(page.locator('.live-warning')).toHaveCount(0);
  await expect(button(page, 'Start')).toBeEnabled();
});
