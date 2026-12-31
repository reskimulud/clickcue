import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import {
  test,
  expect,
  button,
  studio,
  enterLive,
  addTracks,
  demoFile,
  observeMix,
  setLocale,
} from './fixtures';

test('@smoke offline stereo preserves samples, isolates channels and bounds a live crossfade', async ({
  page,
}) => {
  // Load the production Web Audio helper without exposing test APIs in Studio.
  const source = stripTypeScriptTypes(
    readFileSync(path.resolve(__dirname, '../src/lib/outputRouting.ts'), 'utf8'),
  );
  const result = await page.evaluate(async (code) => {
    const { connectOutput }: typeof import('../src/lib/outputRouting') = await import(
      'data:text/javascript;charset=utf-8,' + encodeURIComponent(code)
    );
    const ctx = new OfflineAudioContext(2, 4800, 48000);
    function track(
      samples: number[][],
      gain: number,
      route: 'stereo' | 'left' | 'right',
      offset = 1024,
    ) {
      const src = ctx.createBufferSource();
      const buffer = ctx.createBuffer(samples.length, ctx.length, ctx.sampleRate);
      samples.forEach((values, i) => buffer.getChannelData(i).set(values, offset));
      src.buffer = buffer;
      const fader = ctx.createGain();
      fader.gain.value = gain;
      const change = connectOutput(
        src.connect(fader).connect(ctx.createAnalyser()),
        ctx.destination,
        route,
      );
      src.start();
      return change;
    }
    track(
      [
        [0.25, 0, 0],
        [-0.5, 0, 0],
      ],
      1,
      'stereo',
    );
    track([[0, 0.5, 0, 0.25]], 1.5, 'left');
    track(
      [
        [0, 0, 0.75],
        [0, 0, -0.25],
      ],
      1,
      'right',
    );
    track(
      [
        [0, 0, 0, 0.5, 0.5],
        [0, 0, 0, 0.5, -0.5],
      ],
      1,
      'left',
    );
    track([[1, 1, 1, 1, 1]], 0, 'right');
    // The first 1024 frames hold only the transition. Test pulses follow it.
    // Scheduling before rendering also works without OfflineAudioContext.suspend.
    const change = track([Array(1024).fill(0.5)], 1, 'left', 0);
    change('right');
    const buffer = await ctx.startRendering();
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    let error = 0;
    for (let i = 0; i < 1024; i++) error = Math.max(error, Math.abs(left[i] + right[i] - 0.5));
    return {
      left: Array.from(left.slice(1024, 1029)),
      right: Array.from(right.slice(1024, 1029)),
      before: [left[0], right[0]],
      after: [left[1023], right[1023]],
      error,
      peak: Math.max(...left, ...right),
    };
  }, source);
  expect(result.left).toEqual([0.25, 0.75, 0, 0.875, 0]);
  expect(result.right).toEqual([-0.5, 0, 0.25, 0, 0]);
  expect(result.before).toEqual([0.5, 0]);
  expect(result.after).toEqual([0, 0.5]);
  expect(result.error).toBeLessThan(0.00001);
  expect(result.peak).toBe(0.875);
});

test('routing keeps the faders, resets per project and drives count-in on the selected side', async ({
  page,
}) => {
  const mix = await observeMix(page);
  // Tap the actual stereo master before the hardware destination.
  await page.addInitScript(() => {
    AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
      apply(connect, node, args) {
        if (node instanceof AnalyserNode && args[0] instanceof AudioDestinationNode) {
          const ctx = node.context;
          const split = node.connect(ctx.createChannelSplitter(2));
          const meters = [0, 1].map((i) => {
            const meter = ctx.createAnalyser();
            meter.fftSize = 32768;
            split.connect(meter, i);
            return meter;
          });
          Object.assign(window, {
            audible: () =>
              meters.map((meter) => {
                const data = new Float32Array(meter.fftSize);
                meter.getFloatTimeDomainData(data);
                return data.some((value) => Math.abs(value) > 0.005);
              }),
          });
        }
        return Reflect.apply(connect, node, args);
      },
    });
  });
  const audible = () => page.evaluate('window.audible?.()');
  await studio(page);
  await addTracks(page, 2);
  const routes = page.getByRole('group', { name: 'Routing' }).getByRole('combobox');
  const routing = button(page, 'Routing');
  await routing.click();
  for (const row of await routes.all()) await expect(row).toHaveValue('stereo');
  await routes.nth(0).selectOption('left');
  await routes.nth(1).selectOption('left');
  await routes.nth(2).selectOption('right');
  await expect(routes.nth(3)).toHaveValue('stereo');
  await page.keyboard.press('Escape');
  await expect(routing).toBeFocused();
  await expect(page.locator('.output-side')).toHaveText(['L', 'L', 'R']);
  await page.locator('.track-head-cue .mute-btn').click();
  await enterLive(page);
  await expect(routes.nth(2)).toHaveValue('right');
  await button(page, 'Start').click();
  await expect(page.locator('.count-in')).toBeVisible();
  await expect.poll(audible).toEqual([true, false]);
  const levels = await mix();
  expect(levels[2]).toBe(0);
  await routes.first().selectOption('right');
  await expect.poll(audible).toEqual([false, true]);
  await expect.poll(mix).toEqual(levels);
  await button(page, 'Stop').click();
  await button(page, 'Start').click();
  await expect.poll(audible).toEqual([false, true]);
  await button(page, 'Reset routing').click();
  await expect.poll(audible).toEqual([true, true]);
  await expect.poll(mix).toEqual(levels);
  await button(page, 'Stop').click();
  await routes.first().selectOption('left');
  await page.getByRole('tab', { name: 'Editor' }).click();
  await expect(page.locator('.output-side')).toHaveText(['L']);
  await page.locator('input[type=file]').setInputFiles(demoFile);
  await expect(page.locator('.cue-block')).toHaveCount(2);
  await routing.click();
  await expect(button(page, 'Reset routing')).toBeDisabled();
  await expect(routes.first()).toHaveValue('stereo');
});

test('@a11y @mobile Indonesian routing and independent channel tests', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await studio(page);
  await setLocale(page, 'id');
  if (await page.locator('[data-panel-action="mixer"]').count()) {
    await page.locator('[data-panel-action="mixer"]').click();
    const open = page.locator('.mixer-panel').getByRole('button', { name: 'Routing', exact: true });
    if (info.project.use.hasTouch) await open.tap();
    else await open.click();
    const routingView = page.locator('.mixer-panel').getByRole('group', { name: 'Routing' });
    await routingView.getByRole('combobox').first().selectOption({ label: 'L · Kiri' });
    expect(
      await page.locator('.mixer-panel').evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
    await page.locator('.mixer-panel').getByRole('button', { name: 'Kembali ke mixer' }).click();
    await expect(
      page.locator('.mixer-panel').getByRole('heading', { name: 'Mixer' }),
    ).toBeVisible();
    await page.locator('.mixer-panel .panel-close').click();
  } else {
    const open = button(page, 'Routing');
    if (info.project.use.hasTouch) await open.tap();
    else await open.click();
    const dialog = page.getByRole('dialog', { name: 'Routing' });
    await dialog.getByRole('combobox').first().selectOption({ label: 'L · Kiri' });
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
    await dialog.locator('.command-close').click();
  }
  await enterLive(page);
  for (const side of ['kiri', 'kanan']) {
    await button(page, 'Tes ' + side).click();
    await expect(
      page.locator('.check-result').filter({ hasText: 'hanya terdengar di ' + side }),
    ).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
