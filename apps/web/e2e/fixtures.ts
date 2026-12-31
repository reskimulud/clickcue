import { test as base, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseMcue } from '../src/lib/mcue';

export { expect };
export const demoFile = path.resolve(__dirname, '../public/demo/sound-check.mcue');
export const drums = path.resolve(__dirname, '../public/demo/stage-drums.wav');
export const demo = parseMcue(readFileSync(demoFile));
const font = readFileSync(path.resolve(__dirname, '../src/app/fonts/inter.woff2')).toString(
  'base64',
);

// Avoid third-party network access, including real calls to the voice service.
// Tests that need a response can register an explicit page.route after setup.
export const test = base.extend({
  page: async ({ page, baseURL }, use, info) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/tts') {
        errors.push('Unexpected TTS request');
        return route.abort();
      }
      if (url.origin === baseURL) return route.continue();
      if (url.hostname === 'fonts.googleapis.com') {
        return route.fulfill({
          contentType: 'text/css',
          // Inter's Latin subset omits the arrows in tutorial links and Live Mode shortcuts.
          body: `
            @font-face { font-family: Inter; font-weight: 100 900; src: url(data:font/woff2;base64,${font}) format('woff2') }
            @font-face { font-family: Inter; font-weight: 100 900; src: local('DejaVu Sans'); unicode-range: U+2190, U+2192, U+25B6, U+25CB, U+2713 }
            @font-face { font-family: Inter; font-weight: 100 900; src: local('DejaVu Serif'); unicode-range: U+2922 }
          `,
        });
      }
      if (url.hostname === 'www.youtube-nocookie.com')
        return route.fulfill({ contentType: 'text/html', body: '<title>Offline embed</title>' });
      return route.abort();
    });
    // Exercise the portable file-input path on all browsers.
    await page.addInitScript(() => Reflect.deleteProperty(window, 'showOpenFilePicker'));
    await use(page);
    // Let Studio's final visibility check run before Playwright removes the mock routes.
    if (
      process.env.STUDIO_SYNC === 'true' &&
      info.status === 'passed' &&
      !page.isClosed() &&
      new URL(page.url()).pathname === '/studio'
    )
      await page.goto('about:blank');
    expect(errors).toEqual([]);
  },
});

export async function studio(page: Page) {
  await page.goto('/studio');
  await expect(page.getByLabel('Song title')).toHaveValue('New Song');
}
export async function openDemo(page: Page) {
  await studio(page);
  await page.locator('input[type=file]').setInputFiles(demoFile);
  await expect(page.locator('.cue-block')).toHaveCount(2);
}
export async function enterLive(page: Page) {
  await page.getByRole('tab', { name: 'Live Mode' }).click();
  await expect(page.locator('.live-panel')).toBeVisible();
}
export function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

// Short, distinct PCM pulses avoid large fixtures and exercise real WAV decoding.
export function pulse(index: number) {
  const buffer = Buffer.alloc(44 + 8000 * 2);
  buffer.write('RIFF');
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(8000, 24);
  buffer.writeUInt32LE(16000, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(buffer.length - 44, 40);
  buffer.writeInt16LE(16000, 44 + index * 500);
  return { buffer, name: `pulse-${index}.wav`, mimeType: 'audio/wav' };
}

export async function pick(page: Page, action: string, file: string | ReturnType<typeof pulse>) {
  const chooser = page.waitForEvent('filechooser');
  await button(page, action).click();
  await (await chooser).setFiles(file);
}

export async function addTracks(page: Page, count: number) {
  for (let i = 0; i < count; i++) {
    await pick(page, '+ Add reference', pulse(i));
    await expect(page.locator('.ref-block canvas')).toHaveCount(i + 1);
  }
}

// Observe the post-fader connections of the real Web Audio graph. The first
// analyser belongs to the master, followed by click, cue and reference.
export async function observeMix(page: Page) {
  await page.addInitScript(() => {
    const gains: GainNode[] = [];
    Object.assign(window, {
      readMix: () =>
        gains
          .filter((g) => g.context.state === 'running')
          .map((g) => Math.round(g.gain.value * 100)),
    });
    AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
      apply(connect, node, args) {
        if (node instanceof GainNode && args[0] instanceof AnalyserNode) gains.push(node);
        return Reflect.apply(connect, node, args);
      },
    });
  });
  return () => page.evaluate<number[]>('window.readMix()');
}

export async function openAccount(page: Page, destination = 'Library', id = false) {
  await button(page, id ? 'Akun' : 'Account').click();
  await page.getByRole('dialog').getByRole('button', { name: destination, exact: true }).click();
  await expect(page.getByRole('heading', { name: destination, exact: true })).toBeVisible();
}

export async function accounts(page: Page) {
  const api = {
    user: '',
    next: 'ani',
    offline: false,
    recent: true,
    posts: [] as string[],
    owners: [] as string[],
    payloads: [] as unknown[],
  };
  await page.route('**/account/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice('/account/'.length);
    if (api.offline) return route.fulfill({ status: 503 });
    if (path === 'get-session') {
      const user = { id: api.user, email: api.user + '@example.test' };
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(api.user ? { user } : null),
      });
    }
    if (path === 'projects' && request.method() === 'GET') return route.fulfill({ json: [] });
    api.posts.push(path);
    api.payloads.push(request.postDataJSON());
    if (path === 'sign-in/social')
      return route.fulfill({ json: { url: 'https://accounts.google.com/select' } });
    const owner = request.headers()['x-clickcue-account'];
    api.owners.push(owner);
    if (!api.user) return route.fulfill({ status: 401 });
    if (owner !== api.user) return route.fulfill({ status: 409 });
    if (path === 'delete-user' && !api.recent)
      return route.fulfill({ status: 400, json: { code: 'SESSION_EXPIRED' } });
    if (path === 'revoke-other-sessions') return route.fulfill({ json: { status: true } });
    if (path === 'sign-out' || path === 'delete-user') api.user = '';
    return route.fulfill({ json: { success: true } });
  });
  await page.route('https://accounts.google.com/**', (route) => {
    if (api.next) api.user = api.next;
    const path = api.next ? '/studio' : '/studio?account=cancelled';
    return route.fulfill({ status: 302, headers: { location: new URL(path, page.url()).href } });
  });
  return api;
}

export async function fileAction(page: Page, name: string) {
  await button(page, 'File').click();
  await button(page, name).click();
}

export async function timelineAction(page: Page, name: string) {
  await button(page, 'Timeline actions').click();
  return page.getByRole('menuitem', { name, exact: true });
}
