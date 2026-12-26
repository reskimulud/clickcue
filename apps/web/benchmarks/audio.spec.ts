import os from 'node:os';
import { test, expect, button, pick, pulse } from '../e2e/fixtures';
import { createDefaultProject } from '../src/lib/types';
import { seed, scenarios } from './fixtures';
import { installProbe } from './probe';

for (const scenario of scenarios) {
  test(scenario.id, async ({ page, browser }) => {
    const { count, id } = scenario;
    await page.goto('/tutorial');
    const limits = await page.evaluate(seed, { project: createDefaultProject(), scenario });
    console.log(
      'device',
      JSON.stringify({
        scenario,
        ...limits,
        os: os.platform(),
        cpu: os.cpus()[0]?.model,
        cores: os.availableParallelism(),
        hostMiB: os.totalmem() / 2 ** 20,
        browser: browser.version(),
      }),
    );
    test.skip(limits.skip, 'PCM budget exceeded');
    await page.addInitScript(installProbe);
    const session = await page.context().newCDPSession(page);
    if (id === 'limited') await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const canvas = page.locator('.waveform-canvas');
    const play = async (mode: string, iteration: number) => {
      await button(page, 'Play').click();
      await page.waitForFunction('window.probe.ready > 0', undefined, { timeout: 15000 });
      if (mode === 'cold') await expect(canvas).toHaveCount(count);
      await page.waitForTimeout(mode === 'cold' ? 650 : 100);
      const sample = await page.evaluate<Record<string, number>>('window.sample()');
      expect(sample.sources).toBe(count);
      await button(page, 'Stop').click();
      await session.send('HeapProfiler.collectGarbage');
      const { retained, pcmMiB } = await page.evaluate<Record<string, number>>('window.sample()');
      const heap = await session.send('Runtime.getHeapUsage');
      console.log(
        'result',
        JSON.stringify({
          id,
          mode,
          iteration,
          ...sample,
          retained,
          pcmMiB,
          heapMiB: heap.usedSize / 2 ** 20,
        }),
      );
    };
    for (let i = 0; i < 3; i++) {
      await page.goto('/studio');
      await expect(page.locator('.ref-block')).toHaveCount(count, { timeout: 20000 });
      if (id !== 'overlap') await expect(canvas).toHaveCount(count, { timeout: 20000 });
      await play('cold', i);
    }
    for (let i = 0; i < 5; i++) await play('warm', i);
    await page.locator('.ref-block').first().focus();
    await pick(page, 'Change file', pulse(2));
    await expect(page.locator('.ref-file-name')).toContainText('pulse-2');
    await expect(canvas).toHaveCount(count);
    await page.locator('.arrange-ruler').click({ position: { x: 1, y: 5 } });
    await play('partial', 0);
    page.once('dialog', (dialog) => dialog.accept());
    await button(page, 'New').click();
    await expect(canvas).toHaveCount(0);
    await page.waitForTimeout(200);
    await session.send('HeapProfiler.collectGarbage');
    const { retained, pcmMiB } = await page.evaluate<Record<string, number>>('window.sample()');
    console.log('released', JSON.stringify({ id, retained, pcmMiB }));
  });
}
