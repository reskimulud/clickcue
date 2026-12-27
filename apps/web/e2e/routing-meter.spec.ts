import { button, expect, pick, pulse, studio, test } from './fixtures';

test('reference RMS is post-fader and master RMS follows the routed stereo sum', async ({
  page,
}) => {
  // Extend the PCM fixture to a sustained 500 Hz sine at 25% amplitude.
  const file = pulse(0);
  const frames = 16 * 8000;
  const buffer = Buffer.alloc(44 + frames * 2);
  file.buffer.copy(buffer, 0, 0, 44);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.writeUInt32LE(buffer.length - 44, 40);
  for (let i = 0; i < frames; i++)
    buffer.writeInt16LE(Math.round(8192 * Math.sin((2 * Math.PI * i) / 16)), 44 + i * 2);
  await studio(page);
  await pick(page, '+ Add reference', { ...file, buffer });
  await expect(page.locator('.waveform-canvas')).toBeVisible();
  await page.locator('.track-head-click .mute-btn').click();
  const mute = page.locator('.ref-track-head .mute-btn');
  const meter = (name: string) =>
    page.locator('.meter-' + name + ' .meter-fill').evaluate((el) => {
      const scale = new DOMMatrix(getComputedStyle(el).transform);
      return Math.round((scale.a * scale.d - 1) * 60);
    });
  // +/- 1 dB allows for the meter's 512-frame window and display rounding.
  async function levels(track: number, master: number) {
    await expect
      .poll(async () => Math.abs((await meter('reference')) - track))
      .toBeLessThanOrEqual(1);
    await expect
      .poll(async () => Math.abs((await meter('master')) - master))
      .toBeLessThanOrEqual(1);
  }
  await button(page, 'Play').click();
  // 20 log10(0.25 * 0.7 / sqrt(2)) = -18.15 dBFS. The single master
  // analyser averages left and right, so routing to one side costs 6 dB.
  await levels(-18, -18);
  await button(page, 'Routing').click();
  await page.getByRole('dialog').getByRole('combobox').last().selectOption('right');
  await page.keyboard.press('Escape');
  await levels(-18, -24);
  await mute.click();
  await levels(-60, -60);
  await button(page, 'Stop').click();
  await mute.click();
  await page.locator('.ref-track-head input').press('End');
  await button(page, 'Play').click();
  await levels(-12, -18);
  await button(page, 'Stop').click();
});
