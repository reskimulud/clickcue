import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { button, enterLive, expect, openDemo, studio, test } from './fixtures';

type Mode = 'ok' | 'unsupported' | 'denied' | 'pending' | 'opening' | 'failed';
async function mockMidi(page: Page, mode: Mode = 'ok') {
  await page.addInitScript((mode) => {
    const requests: MIDIOptions[] = [];
    const inputs = new Map<string, EventTarget>();
    const access = Object.assign(new EventTarget(), { inputs });
    let grant = () => {};
    let active = 0;
    const wait = () =>
      new Promise<void>((resolve) => {
        grant = resolve;
      });
    const ports = ['Pedal', 'Keys'].map((name, i) => {
      const id = 'port-' + i;
      const port = Object.assign(new EventTarget(), {
        id,
        name,
        state: 'connected',
        connection: 'closed',
        async open() {
          if (mode === 'failed') throw Error('Device unavailable');
          if (mode === 'opening') await wait();
          if (port.connection !== 'open') active++;
          port.connection = 'open';
          access.dispatchEvent(new Event('statechange'));
          return port;
        },
        async close() {
          if (port.connection === 'open') active--;
          port.connection = 'closed';
          return port;
        },
      });
      inputs.set(id, port);
      return port;
    });
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value:
        mode === 'unsupported'
          ? undefined
          : async (options: MIDIOptions) => {
              requests.push(options);
              if (mode === 'denied') throw new DOMException('Private reason', 'NotAllowedError');
              if (mode === 'pending') await wait();
              return access;
            },
    });
    Object.assign(window, {
      requests,
      grant: () => grant(),
      active: () => active,
      sendMidi(i: number, bytes: number[]) {
        ports[i].dispatchEvent(
          Object.assign(new Event('midimessage'), { data: Uint8Array.from(bytes) }),
        );
      },
      plug(i: number, connected: boolean) {
        const port = ports[i];
        port.state = connected ? 'connected' : 'disconnected';
        if (connected) inputs.set(port.id, port);
        else inputs.delete(port.id);
        access.dispatchEvent(new Event('statechange'));
      },
    });
  }, mode);
}

const send = (page: Page, bytes: number[], index = 0) =>
  page.evaluate(`window.sendMidi(${index},${JSON.stringify(bytes)})`);
const mapping = (page: Page, name: string) => button(page, 'Learn ' + name);
async function learn(page: Page, name: string, number: number, status = 0x90) {
  await mapping(page, name).click();
  await send(page, [status, number, 127]);
  await send(page, [status, number, 0]);
  await expect(mapping(page, name)).toBeEnabled();
}
async function connected(page: Page) {
  await mockMidi(page);
  await openDemo(page);
  await enterLive(page);
  expect(await page.evaluate('window.requests')).toEqual([]);
  await button(page, 'Connect MIDI').click();
  await button(page, '1 · Pedal').click();
  await expect(page.getByText('MIDI connected', { exact: true })).toBeVisible();
  expect(await page.evaluate('window.requests')).toEqual([{ sysex: false }]);
}

test('@smoke learn never plays, held notes and CC trigger once, collisions preserve bindings', async ({
  page,
}) => {
  await connected(page);
  const start = button(page, 'Start');
  const stop = button(page, 'Stop');
  await learn(page, 'Play / Stop', 60);
  await learn(page, 'Next section', 20, 0xb1);
  await learn(page, 'Previous section', 21, 0xb1);
  await mapping(page, 'Stop').click();
  await send(page, [0x90, 60, 110]);
  await expect(page.getByText(/Already assigned to Play/)).toBeVisible();
  await expect(start).toBeVisible();
  await button(page, 'Cancel Stop').click();
  await send(page, [0x90, 60, 127]);
  await send(page, [0x80, 60, 100]);
  await send(page, [0x91, 60, 127]);
  await send(page, [0x90, 60, 127], 1);
  await expect(start).toBeVisible();
  await send(page, [0x90, 60, 127]);
  await expect(stop).toBeVisible();
  await expect(page.locator('.count-in')).toBeVisible();
  await send(page, [0x90, 60, 127]);
  await send(page, [0x90, 60, 0]);
  await expect(stop).toBeVisible();
  await send(page, [0x90, 60, 1]);
  await expect(start).toBeVisible();
  const section = page.locator('.live-section-name');
  await send(page, [0xb1, 20, 64]);
  await expect(section).toHaveText('Verse');
  await send(page, [0xb1, 21, 127]);
  await send(page, [0xb1, 20, 127]);
  await expect(section).toHaveText('Intro');
  await send(page, [0xb1, 20, 0]);
  await send(page, [0xb1, 20, 127]);
  await expect(section).toHaveText('Verse');
  await expect(start).toBeVisible();
});

test('play, stop and section navigation reuse Live transport across lost devices and reconnect', async ({
  page,
}) => {
  await connected(page);
  await learn(page, 'Play', 61);
  await learn(page, 'Stop', 62);
  await learn(page, 'Next section', 20, 0xb0);
  await send(page, [0x90, 61, 127]);
  await expect(button(page, 'Stop')).toBeVisible();
  await send(page, [0xb0, 20, 127]);
  await expect(page.locator('.live-section-name')).toHaveText('Verse');
  await expect(page.locator('.count-in')).toBeVisible();
  await page.evaluate('window.plug(0,false)');
  await expect(page.locator('.midi')).toContainText('disconnected');
  await button(page, 'Stop').click();
  await page.evaluate('window.plug(0,true)');
  await send(page, [0x90, 61, 127]);
  await expect(button(page, 'Start')).toBeVisible();
  await button(page, '2 · Pedal').click();
  await expect(page.getByText('Note 61 · Ch 1')).toBeVisible();
  await expect(button(page, 'Start')).toBeVisible();
  await send(page, [0x90, 61, 127]);
  await expect(button(page, 'Stop')).toBeVisible();
  await send(page, [0x90, 62, 127]);
  await expect(button(page, 'Start')).toBeVisible();
  await button(page, 'Disconnect MIDI').click();
  await expect.poll(() => page.evaluate('window.active()')).toBe(0);
  await send(page, [0x90, 61, 127]);
  await expect(button(page, 'Start')).toBeVisible();
});

test('mappings stay local to one input, can be cleared and cannot hijack typing, dialogs or Editor', async ({
  page,
}) => {
  await connected(page);
  await learn(page, 'Play', 60);
  await button(page, '2 · Keys').click();
  await expect(page.getByText('Unassigned')).toHaveCount(5);
  await button(page, '1 · Pedal').click();
  await expect(page.getByText('Note 60 · Ch 1')).toBeVisible();
  await page.evaluate(() => document.body.appendChild(document.createElement('input')).focus());
  await send(page, [0x90, 60, 100]);
  await send(page, [0x80, 60, 0]);
  await expect(button(page, 'Start')).toBeVisible();
  await page.evaluate(() =>
    document.body.appendChild(document.createElement('dialog')).showModal(),
  );
  await send(page, [0x90, 60, 127]);
  await send(page, [0x90, 60, 0]);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).not.toBeVisible();
  await expect(page.locator('.live-section-name')).toHaveText('Intro');
  await expect(button(page, 'Start')).toBeVisible();
  await button(page, 'Clear mapping for Play').click();
  await expect(page.getByText('Unassigned')).toHaveCount(5);
  await learn(page, 'Play', 62);
  await page.getByRole('tab', { name: 'Editor' }).click();
  await expect.poll(() => page.evaluate('window.active()')).toBe(0);
  await send(page, [0x90, 62, 127]);
  await expect(button(page, 'Play')).toBeVisible();
  await enterLive(page);
  await button(page, 'Connect MIDI').click();
  await button(page, '1 · Pedal').click();
  await expect(page.getByText('Note 62 · Ch 1')).toBeVisible();
  await button(page, 'Reset mappings').click();
  await expect(page.getByText('Unassigned')).toHaveCount(5);
  await send(page, [0x90, 62, 127]);
  await expect(button(page, 'Start')).toBeVisible();
});

test('hot-plug stays opt-in, blocked storage keeps mappings for this tab and pagehide releases the port', async ({
  page,
}) => {
  await mockMidi(page);
  await studio(page);
  await enterLive(page);
  await page.evaluate('window.plug(0,false); window.plug(1,false)');
  await button(page, 'Connect MIDI').click();
  await expect(page.locator('.midi')).toContainText('No MIDI inputs found');
  await page.evaluate('window.plug(0,true)');
  await expect(button(page, '1 · Pedal')).toBeVisible();
  expect(await page.evaluate('window.active()')).toBe(0);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Blocked', 'SecurityError');
    };
  });
  await button(page, '1 · Pedal').click();
  await learn(page, 'Play', 61);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('pagehide'));
  });
  await expect(button(page, 'Connect MIDI')).toBeVisible();
  expect(await page.evaluate('window.active()')).toBe(0);
  await button(page, 'Connect MIDI').click();
  await button(page, '1 · Pedal').click();
  await expect(page.getByText('Note 61 · Ch 1')).toBeVisible();
  await expect(button(page, 'Start')).toBeVisible();
});

test('blocked audio gives recovery guidance and a MIDI Stop cancels pending startup', async ({
  page,
}) => {
  await connected(page);
  await learn(page, 'Play', 61);
  await learn(page, 'Stop', 62);
  await page.evaluate(() => {
    AudioContext.prototype.resume = async () => {
      throw new DOMException('Blocked', 'NotAllowedError');
    };
  });
  await send(page, [0x90, 61, 127]);
  await expect(page.locator('.midi')).toContainText('Tap Start');
  await send(page, [0x90, 61, 0]);
  await page.evaluate(() => {
    AudioContext.prototype.resume = () => new Promise<void>(() => {});
  });
  await page.evaluate('window.sendMidi(0,[144,61,127]); window.sendMidi(0,[144,62,127])');
  await expect(page.locator('.midi')).not.toContainText('Tap Start');
  await expect(button(page, 'Start')).toBeVisible();
});

for (const mode of ['unsupported', 'denied', 'pending', 'opening', 'failed'] as const) {
  test(
    'MIDI ' + mode + ' keeps manual transport and ignores late permission or open',
    async ({ page }) => {
      await mockMidi(page, mode);
      await studio(page);
      await enterLive(page);
      const panel = page.locator('.midi');
      if (mode === 'unsupported') {
        await expect(panel).toContainText('Web MIDI is unavailable');
        await expect(button(page, 'Connect MIDI')).toHaveCount(0);
      } else {
        await button(page, 'Connect MIDI').click();
        if (mode === 'opening' || mode === 'failed') await button(page, '1 · Pedal').click();
        if (mode === 'denied') await expect(panel).toContainText('MIDI access denied');
        if (mode === 'failed') await expect(panel).toContainText('Could not open MIDI');
        if (mode === 'pending' || mode === 'opening') {
          await button(page, 'Disconnect MIDI').click();
          await page.evaluate('window.grant()');
          await expect(button(page, 'Connect MIDI')).toBeVisible();
          await expect.poll(() => page.evaluate('window.active()')).toBe(0);
        }
      }
      await expect(button(page, 'Start')).toBeVisible();
      await page.locator('.live-section-name').click();
      await page.keyboard.press('Space');
      await button(page, 'Stop').click();
      await expect(button(page, 'Start')).toBeVisible();
    },
  );
}

test('@a11y @mobile Indonesian MIDI controls fit at 320px and work with touch or keyboard', async ({
  page,
}, info) => {
  await mockMidi(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await studio(page);
  await enterLive(page);
  await page.locator('.lang-toggle select').selectOption('id');
  for (const name of ['Hubungkan MIDI', '1 · Pedal', 'Pelajari Putar']) {
    if (info.project.use.hasTouch) await button(page, name).tap();
    else await button(page, name).press('Enter');
  }
  await send(page, [0x9f, 65, 1]);
  await expect(page.getByText('Not 65 · Kanal 16')).toBeVisible();
  const scan = await new AxeBuilder({ page })
    .include('.midi')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(scan.violations.map((v) => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
