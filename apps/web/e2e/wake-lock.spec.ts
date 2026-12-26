import { test, expect, studio, enterLive, button } from './fixtures';

test('@mobile screen wake lock follows visibility, mode and user intent without playing audio', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let active = 0;
    let hidden = false;
    Object.defineProperty(document, 'visibilityState', {
      get: () => (hidden ? 'hidden' : 'visible'),
    });
    Object.assign(window, {
      activeLocks: () => active,
      toggleVisibility: () => {
        hidden = !hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      },
    });
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        request: async (type: string) => {
          if (type !== 'screen') throw new Error();
          active++;
          const sentinel = Object.assign(new EventTarget(), {
            released: false,
            release: async () => {
              if (!sentinel.released) {
                active--;
                sentinel.released = true;
                sentinel.dispatchEvent(new Event('release'));
              }
            },
          });
          return sentinel;
        },
      },
    });
  });
  await studio(page);
  await enterLive(page);
  const count = () => page.evaluate('window.activeLocks()');
  const toggle = page.getByRole('checkbox', { name: 'Keep screen awake' });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect.poll(count).toBe(1);
  await page.evaluate('window.toggleVisibility()');
  await expect.poll(count).toBe(0);
  await page.evaluate('window.toggleVisibility()');
  await expect.poll(count).toBe(1);
  await expect(button(page, 'Start')).toBeEnabled();
  await toggle.uncheck();
  await expect.poll(count).toBe(0);
  await toggle.click();
  await expect.poll(count).toBe(1);
  await page.getByRole('tab', { name: 'Editor' }).click();
  await expect.poll(count).toBe(0);
  await enterLive(page);
  await expect(toggle).not.toBeChecked();
});

for (const result of ['denied', 'unsupported', 'late']) {
  test('wake lock ' + result + ' never blocks playback or leaks a late grant', async ({ page }) => {
    await page.addInitScript((mode) => {
      const wakeLock = {
        request: async () => {
          if (mode === 'denied') throw new Error('internal message');
          await new Promise<void>((resolve) => Object.assign(window, { grant: resolve }));
          return {
            release: async () => {
              Object.assign(window, { released: true });
            },
          };
        },
      };
      Object.defineProperty(navigator, 'wakeLock', {
        value: mode === 'unsupported' ? undefined : wakeLock,
      });
    }, result);
    await studio(page);
    await enterLive(page);
    const toggle = page.getByRole('checkbox', { name: 'Keep screen awake' });
    if (result === 'unsupported') {
      await expect(toggle).toBeDisabled();
      await expect(page.locator('#wake-status')).toContainText('Not supported');
    } else {
      await toggle.click();
      if (result === 'late') {
        await page.waitForFunction('typeof window.grant==="function"');
        await page.getByRole('tab', { name: 'Editor' }).click();
        await page.evaluate('window.grant()');
        await page.waitForFunction('window.released === true');
        await enterLive(page);
      } else {
        await expect(page.locator('#wake-status')).toContainText('Request denied');
        await expect(toggle).not.toBeChecked();
      }
    }
    await button(page, 'Start').click();
    await expect(button(page, 'Stop')).toBeVisible();
    await button(page, 'Stop').click();
  });
}
