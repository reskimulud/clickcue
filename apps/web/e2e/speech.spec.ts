import { createHash } from 'node:crypto';
import { cueSignature } from '../src/lib/tts';
import { server } from './cloudServer';
import { button, demo, expect, studio, test, openAccount } from './fixtures';

if (
  process.env.ACCOUNT_API_ORIGIN &&
  process.env.STUDIO_SYNC === 'true' &&
  process.env.STUDIO_MCP === 'true'
) {
  test('@mobile accepted draft speech syncs and plays offline on a fresh device', async ({
    page,
    browser,
    baseURL,
  }) => {
    const cloud = server();
    await cloud.connect(page);
    await studio(page);
    await openAccount(page);
    await button(page, 'Set up sync').click();
    await button(page, 'Sync this song').click();
    await expect(page.locator('.song-sync').getByText('Synced', { exact: true })).toBeVisible();
    const [project] = cloud.projects.values();
    const version = project.head;
    const section = cloud.versions.get(version)!.song.sections[0].id;
    const text = 'Ready';
    const language = 'en-US';
    const key = createHash('sha256')
      .update(cueSignature({ text, languageCode: language, voice: '', speakingRate: 1 }))
      .digest('hex');
    const { base64 } = Object.values(demo.audio)[0];
    const hash = createHash('sha256').update(Buffer.from(base64, 'base64')).digest('hex');
    const id = 'a'.repeat(64);
    let answered = false;
    await page.route(/\/account\/projects\/[^/]+\/drafts(\/.*)?$/, async (route) => {
      expect(route.request().headers()['x-clickcue-account']).toBe('ani');
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/drafts'))
        return route.fulfill({
          json: answered
            ? []
            : [
                {
                  id,
                  version,
                  name: 'Studio Helper',
                  client: 'https://assistant.example.test',
                  createdAt: new Date().toISOString(),
                  changes: [{ action: 'add_cue', section, bar: 1, beat: 1, text, language }],
                  speech: [key],
                },
              ],
        });
      if (path.endsWith('/' + id + '/speech/0'))
        return route.fulfill({ json: { clips: [{ key, hash, base64 }] } });
      expect(path.endsWith('/' + id + '/answer')).toBe(true);
      answered = true;
      return route.fulfill({ json: { success: true } });
    });
    await button(page, 'Back to Studio').click();
    if (
      await page
        .locator('.compact-title-btn')
        .isVisible()
        .catch(() => false)
    ) {
      await page.locator('.compact-title-btn').click();
      await button(page, 'Review assistant drafts').click();
    } else {
      await button(page, 'Song actions').click();
      await button(page, 'Review assistant drafts').click();
    }
    await expect(page.getByText('Changed cues with speech ready — 1')).toBeVisible();
    expect(project.head).toBe(version);
    await button(page, 'Accept draft').click();
    await expect
      .poll(() => cloud.versions.get(project.head)?.clips[key], { timeout: 15000 })
      .toBe(hash);
    await expect.poll(() => answered).toBe(true);

    const device = await browser.newPage({ baseURL, serviceWorkers: 'block' });
    try {
      const requests: string[] = [];
      await device.route('**/*', (route) => {
        const url = route.request().url();
        if (new URL(url).pathname === '/tts') requests.push(url);
        return url.startsWith(baseURL!) ? route.continue() : route.abort();
      });
      await cloud.connect(device);
      await studio(device);
      await openAccount(device);
      await button(device, 'Open song').click();
      await device
        .getByRole('dialog', { name: 'Open song' })
        .getByRole('button', { name: 'Open song' })
        .click();
      await expect(device.getByRole('dialog')).toHaveCount(0);
      await expect(device.locator('.song-status')).toHaveAttribute('data-sync', 'synced');
      expect(cloud.downloads).toEqual([hash]);
      await device.context().setOffline(true);
      await device.evaluate(() => {
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          start.apply(this, args);
          if (this.buffer && this.buffer.duration > 0.5)
            document.documentElement.dataset.spoken = 'yes';
        };
      });
      await button(device, 'Play').click();
      await expect(device.locator('html')).toHaveAttribute('data-spoken', 'yes');
      await button(device, 'Stop').click();
      expect(requests).toEqual([]);
      await device.goto('about:blank');
    } finally {
      await device.close();
    }
  });
}
