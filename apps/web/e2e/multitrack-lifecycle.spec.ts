import {
  fileAction,
  expect,
  test,
  button,
  studio,
  enterLive,
  observeMix,
  pick,
  pulse,
  demoFile,
} from './fixtures';

test('same-name replacements update both the waveform and the played samples', async ({ page }) => {
  test.setTimeout(90000);
  await page.addInitScript(() => {
    const samples: number[] = [];
    Object.assign(window, { samples });
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer) {
        const data = this.buffer.getChannelData(0);
        let peak = 0;
        for (let i = 1; i < data.length; i++)
          if (Math.abs(data[i]!) > Math.abs(data[peak]!)) peak = i;
        samples.push(peak / data.length);
      }
      start.apply(this, args);
    };
  });
  await studio(page);
  const canvas = page.locator('.waveform-canvas');
  async function verifyPlayback(expected: number) {
    await page.locator('.arrange-ruler').click({ position: { x: 1, y: 5 } });
    await button(page, 'Play').click();
    await expect
      .poll(() => page.evaluate<number>('window.samples.at(-1)'))
      .toBeCloseTo(expected, 3);
    await button(page, 'Stop').click();
  }
  for (let i = 1; i <= 10; i++) {
    await pick(page, '+ Add reference', { ...pulse(i), name: 'fixture.wav' });
    await expect(canvas).toHaveCount(1);
    await verifyPlayback((i * 250) / 8000);
    await page.locator('.ref-block').focus();
    await pick(page, 'Change file', { ...pulse(i + 10), name: 'fixture.wav' });
    const expected = ((i + 10) * 250) / 8000;
    await expect
      .poll(async () =>
        canvas.evaluate((el) => {
          const canvas = el as HTMLCanvasElement;
          const { data } = canvas.getContext('2d')!.getImageData(0, 20, canvas.width, 1);
          const first = data.findIndex((v, n) => n % 4 === 3 && v > 0);
          return Math.floor(first / 4) / canvas.width;
        }),
      )
      .toBeCloseTo(expected, 2);
    await verifyPlayback(expected);
    await page.locator('.ref-block').focus();
    page.once('dialog', (d) => d.accept());
    await button(page, 'Delete').click();
    await expect(canvas).toHaveCount(0);
    await expect(page.locator('.ref-track-head')).toHaveCount(0);
  }
});

test('project changes, mode switches and navigation release the running graph', async ({
  page,
}) => {
  test.setTimeout(90000);
  const mix = await observeMix(page);
  await studio(page);
  for (let i = 0; i < 10; i++) {
    await page.locator('input[type=file]').setInputFiles(demoFile);
    await expect(page.locator('.cue-block')).toHaveCount(2);
    await button(page, 'Play').click();
    await expect.poll(mix).toHaveLength(3);
    await enterLive(page);
    await expect.poll(mix).toEqual([]);
    await page.getByRole('tab', { name: 'Editor' }).click();
    await button(page, 'Play').click();
    await expect.poll(mix).toHaveLength(3);
    page.once('dialog', (d) => d.accept());
    await fileAction(page, 'New');
    await expect.poll(mix).toEqual([]);
    await expect(page.locator('.ref-track-head')).toHaveCount(0);
  }
  for (let i = 0; i < 5; i++) {
    await button(page, 'Play').click();
    await expect.poll(mix).toHaveLength(3);
    await page.locator('.brand').click();
    await expect(page).toHaveURL('/');
    await expect.poll(mix).toEqual([]);
    await page.locator('.lp-header a[href="/studio"]').click();
    await expect(button(page, 'Play')).toBeVisible();
  }
});

test('an old file picker cannot attach its result after New', async ({ page }) => {
  await page.addInitScript(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      File.prototype.arrayBuffer = read;
      await new Promise<void>((resolve) => Object.assign(window, { finishRead: resolve }));
      return read.call(this);
    };
  });
  await studio(page);
  await pick(page, '+ Add reference', pulse(1));
  await page.waitForFunction('typeof window.finishRead === "function"');
  page.once('dialog', (d) => d.accept());
  await fileAction(page, 'New');
  await page.evaluate('window.finishRead()');
  await expect(button(page, '+ Add reference')).toBeEnabled();
  await expect(page.locator('.ref-track-head')).toHaveCount(0);
  await expect(page.locator('.ref-block')).toHaveCount(0);
});
