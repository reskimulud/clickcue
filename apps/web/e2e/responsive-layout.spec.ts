import { test, expect, openDemo, button, addAction, openTools, closeTools } from './fixtures';
import type { Page } from '@playwright/test';

async function geometry(page: Page) {
  return page.evaluate(() => {
    const rect = (selector: string) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: Math.round(r.x),
        y: Math.round(r.y),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    };
    const root = document.querySelector('main.studio')!;
    return {
      layout: root.getAttribute('data-layout')!,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      header: rect('.studio-header'),
      transport: rect('.transport'),
      workspace: rect('.editor-workspace'),
      arrange: rect('.arrange-grid'),
      timeline: rect('.arrange-scroll'),
      contentWidth: Math.round(
        document.querySelector('.arrange-content')?.getBoundingClientRect().width ?? 0,
      ),
      actions: rect('.responsive-actions'),
      actionButtons: Array.from(document.querySelectorAll('.responsive-actions .action-item')).map(
        (el) => {
          const r = el.getBoundingClientRect();
          return {
            name: el.getAttribute('title'),
            width: Math.round(r.width),
            height: Math.round(r.height),
          };
        },
      ),
      drawer: rect('.inspector-drawer'),
      inspector: rect('.inspector'),
      masterInline: document.querySelectorAll('.arrange-grid .master-meter').length,
      compactHeader: document.querySelectorAll('.compact-header').length,
      desktopTabs: document.querySelectorAll('.studio-tabs [role=tab]').length,
      snapInTransport: document.querySelectorAll('.compact-transport .snap-control select').length,
    };
  });
}

test('responsive layouts choose the right chrome and leave usable timeline space', async ({
  page,
}, info) => {
  const views = [
    [320, 568, 'phone'],
    [360, 800, 'phone'],
    [390, 844, 'phone'],
    [430, 932, 'phone'],
    [768, 1024, 'tablet'],
    [844, 390, 'landscape'],
    [1024, 480, 'landscape'],
    [1024, 768, 'compact'],
    [1280, 720, 'wide'],
    [1366, 768, 'wide'],
    [1440, 900, 'wide'],
    [1920, 1080, 'wide'],
    [2560, 1440, 'wide'],
  ] as const;
  const report: unknown[] = [];
  for (const [width, height, layout] of views) {
    await page.setViewportSize({ width, height });
    await page.goto('/studio');
    await expect(page.locator('main.studio')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const g = await geometry(page);
    report.push({ width, height, ...g });
    expect.soft(g.layout, `${width}x${height} layout`).toBe(layout);
    expect.soft(g.scrollWidth, `${width}x${height} width`).toBeLessThanOrEqual(width);
    expect.soft(g.scrollHeight, `${width}x${height} height`).toBeLessThanOrEqual(height);
    // Default zoom 40 px/s over the 16 s demo song yields a 720 px content canvas.
    expect.soft(g.contentWidth, `${width}x${height} zoom`).toBeGreaterThanOrEqual(720);
    expect
      .soft(g.timeline!.height, `${width}x${height} height usable`)
      .toBeGreaterThan(height * 0.65);
    if (layout === 'phone') {
      expect.soft(g.header!.height).toBe(52);
      expect.soft(g.transport!.height).toBe(48);
      expect.soft(g.timeline!.width).toBeGreaterThanOrEqual(width - 60);
      expect.soft(g.actions!.height).toBeGreaterThanOrEqual(58);
      expect.soft(g.actions!.height).toBeLessThanOrEqual(70);
      expect
        .soft(g.actionButtons.map((b) => b.name))
        .toEqual(['Add', 'Mixer', 'Inspector', 'Tools']);
      expect.soft(new Set(g.actionButtons.map((b) => b.width)).size).toBe(1);
      for (const action of g.actionButtons) expect.soft(action.height).toBeGreaterThanOrEqual(44);
      expect.soft(g.masterInline).toBe(0);
      expect.soft(g.compactHeader).toBe(1);
      expect.soft(g.desktopTabs).toBe(0);
    } else if (layout === 'tablet') {
      expect.soft(g.header!.height).toBe(56);
      expect.soft(g.transport!.height).toBe(52);
      expect.soft(g.timeline!.width).toBeGreaterThanOrEqual(width - 73);
      expect.soft(g.masterInline).toBe(0);
      expect.soft(g.snapInTransport).toBe(1);
      expect.soft(g.compactHeader).toBe(1);
    } else if (layout === 'landscape') {
      expect.soft(g.header!.y).toBe(g.transport!.y);
      expect.soft(g.transport!.x).toBeGreaterThanOrEqual(g.header!.width - 1);
      expect.soft(g.actions!.x).toBeGreaterThanOrEqual(width - 66);
      expect.soft(g.actions!.height).toBeGreaterThanOrEqual(height - 55);
      expect.soft(g.timeline!.width).toBeGreaterThanOrEqual(width - 125);
      expect.soft(g.masterInline).toBe(0);
      expect.soft(g.actionButtons.length).toBe(4);
    } else if (layout === 'compact') {
      expect.soft(g.desktopTabs).toBe(2);
      expect.soft(g.compactHeader).toBe(0);
      expect.soft(g.actions).toBeNull();
      expect.soft(g.masterInline).toBe(1);
      expect.soft(g.inspector).toBeNull();
      expect.soft(g.timeline!.width).toBeGreaterThanOrEqual(width - 217);
    } else {
      expect.soft(g.desktopTabs).toBe(2);
      expect.soft(g.actions).toBeNull();
      expect.soft(g.masterInline).toBe(1);
      expect.soft(g.inspector!.width).toBe(320);
      expect.soft(g.timeline!.width).toBeGreaterThanOrEqual(width - 537);
    }
  }
  await info.attach('timeline-metrics', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  });
});

test('breakpoints choose compact, tablet, phone and wide at their exact edges', async ({
  page,
}) => {
  const edges = [
    [720, 'phone'],
    [721, 'tablet'],
    [900, 'tablet'],
    [901, 'compact'],
    [1199, 'compact'],
    [1200, 'wide'],
  ] as const;
  for (const [width, layout] of edges) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/studio');
    await expect(page.locator('main.studio')).toBeVisible();
    const g = await geometry(page);
    expect(g.layout, String(width)).toBe(layout);
    if (layout === 'tablet') {
      expect(g.snapInTransport).toBe(1);
      expect(g.actions).not.toBeNull();
      expect(g.compactHeader).toBe(1);
    } else if (layout === 'phone') {
      expect(g.snapInTransport).toBe(0);
      expect(g.compactHeader).toBe(1);
    } else if (layout === 'compact') {
      expect(g.desktopTabs).toBe(2);
      expect(g.actions).toBeNull();
      expect(g.masterInline).toBe(1);
      expect(g.inspector).toBeNull();
      await page.locator('.transport .inspector-toggle').click();
      await expect(page.locator('.inspector-drawer')).toBeVisible();
      const drawer = await geometry(page);
      expect(drawer.timeline!.width).toBe(
        await page.evaluate(() =>
          Math.round(document.querySelector('.arrange-scroll')!.getBoundingClientRect().width),
        ),
      );
      expect(drawer.drawer!.x).toBe(0);
      await page.keyboard.press('Escape');
      await expect(page.locator('.inspector')).toHaveCount(0);
      await expect(page.locator('.transport .inspector-toggle')).toBeFocused();
    } else {
      expect(g.desktopTabs).toBe(2);
      expect(g.inspector!.width).toBe(320);
      expect(g.actions).toBeNull();
    }
  }
});

test('compact desktop keeps inline mixer, routing and master meter', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openDemo(page);
  await expect(page.locator('.arrange-grid .master-meter')).toHaveCount(1);
  await expect(page.locator('.track-head-click .track-gain')).toHaveCount(1);
  await expect(page.locator('.ruler-head .output-open')).toBeVisible();
  await page.locator('.ruler-head .output-open').click();
  await expect(page.getByRole('dialog', { name: 'Routing' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.inspector')).toHaveCount(0);
  const closed = await geometry(page);
  expect(closed.timeline!.width).toBeGreaterThanOrEqual(800);
  await page.locator('.transport .inspector-toggle').click();
  const open = await geometry(page);
  expect(open.timeline!.width).toBe(closed.timeline!.width);
  expect(open.timeline!.x).toBe(closed.timeline!.x);
  await expect(page.locator('.inspector-drawer')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.inspector')).toHaveCount(0);
  await page.locator('.arrange-ruler').click({ position: { x: 80, y: 10 } });
  await expect(page.getByLabel('Section name')).toHaveCount(0);
  await page.locator('.transport .inspector-toggle').click();
  await expect(page.getByLabel('Section name')).toHaveValue('Intro');
  await button(page, 'Project inspector').click();
  await expect(page.locator('.inspector')).toHaveCount(0);
});

test('rotation and resize preserve selection, panel, title edit, clipboard and playback', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page);
  await page.locator('.cue-block').first().click();
  const action = page.locator('[data-panel-action="inspector"]');
  await expect(action).toHaveClass(/has-selection/);
  await action.click();
  await expect(page.locator('.inspector-medium')).toBeVisible();
  const cueText = await page.getByLabel(/Cue text/).inputValue();

  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(page.locator('main.studio')).toHaveAttribute('data-layout', 'tablet');
  const tablet = await geometry(page);
  expect(tablet.layout).toBe('tablet');
  await expect(page.locator('.inspector')).toBeVisible();
  await expect(page.getByLabel(/Cue text/)).toHaveValue(cueText);
  expect(tablet.timeline!.width).toBeGreaterThanOrEqual(690);

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.locator('main.studio')).toHaveAttribute('data-layout', 'compact');
  const compact = await geometry(page);
  expect(compact.layout).toBe('compact');
  await expect(page.locator('.inspector-drawer')).toBeVisible();
  await expect(page.getByLabel(/Cue text/)).toHaveValue(cueText);
  expect(compact.timeline!.width).toBeGreaterThanOrEqual(800);

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('main.studio')).toHaveAttribute('data-layout', 'wide');
  const wide = await geometry(page);
  expect(wide.layout).toBe('wide');
  await expect(page.locator('.inspector')).toBeVisible();
  await expect(page.getByLabel(/Cue text/)).toHaveValue(cueText);
  expect(wide.timeline!.x).toBe(488);

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('main.studio')).toHaveAttribute('data-layout', 'landscape');
  const landscape = await geometry(page);
  expect(landscape.layout).toBe('landscape');
  await expect(page.locator('.inspector-medium')).toBeVisible();
  await expect(page.getByLabel(/Cue text/)).toHaveValue(cueText);
  await page.locator('.studio-panel .panel-close').click();
  await expect(page.locator('.inspector')).toHaveCount(0);
  await expect(action).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('main.studio')).toHaveAttribute('data-layout', 'phone');
  await page.locator('.cue-block').first().click();
  await page.keyboard.press('Control+c');
  const titleButton = page.locator('.compact-title-btn');
  await titleButton.click();
  const title = page.getByLabel('Song title');
  await title.fill('Rotated rehearsal');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('main.studio')).toHaveAttribute('data-layout', 'landscape');
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await expect(title).toHaveValue('Rotated rehearsal');
  const box = (await sheet.boundingBox())!;
  expect(box.x).toBeGreaterThan(300);
  expect(box.x + box.width).toBeLessThanOrEqual(845);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(titleButton).toBeFocused();
  await expect(titleButton).toContainText('Rotated rehearsal');
  await expect(page.locator('.cue-block').first()).toHaveAttribute('aria-pressed', 'true');
  await openTools(page);
  await expect(
    page.locator('.tools-panel').getByRole('button', { name: 'Paste at the playhead' }),
  ).toBeEnabled();
  await closeTools(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, 'Play').click();
  await expect(button(page, 'Stop')).toBeVisible();
  await page.locator('[data-panel-action="mixer"]').click();
  await expect(page.locator('.mixer-panel')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('main.studio')).toHaveAttribute('data-layout', 'landscape');
  await expect(page.locator('.mixer-panel')).toBeVisible();
  const time = await page.locator('.transport-time').textContent();
  await expect(page.locator('.transport-time')).not.toHaveText(time!);
  await button(page, 'Stop').click();
  await expect(button(page, 'Play')).toBeVisible();
});

test('long titles ellipsize in the compact header and reflow remains usable at 200% zoom', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page);
  await page.locator('.compact-title-btn').click();
  await page
    .getByLabel('Song title')
    .fill('A very long rehearsal title for a narrow phone screen '.repeat(2));
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  const title = page.locator('.compact-title-btn');
  expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  expect(
    await page.locator('.compact-title-text').evaluate((el) => getComputedStyle(el).textOverflow),
  ).toBe('ellipsis');
  await title.click();
  await expect(page.getByLabel('Song title')).toHaveValue(/A very long rehearsal title/);
  await page.keyboard.press('Escape');

  // CSS viewport 640 × 400 behaves like a 1280 × 800 desktop at 200% zoom.
  await page.setViewportSize({ width: 640, height: 400 });
  await page.goto('/studio');
  await expect(page.locator('main.studio')).toBeVisible();
  const zoomed = await geometry(page);
  expect(zoomed.layout).toBe('landscape');
  expect(zoomed.scrollWidth).toBeLessThanOrEqual(640);
  expect(zoomed.actions).not.toBeNull();
  expect(zoomed.transport!.height).toBeLessThanOrEqual(52);
  expect(zoomed.timeline!.width).toBeGreaterThanOrEqual(480);
});

test('Add sheet entries appear in order and respect empty-song guards', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/studio');
  await expect(page.locator('main.studio')).toBeVisible();
  await page.locator('.arrange-ruler').click({ position: { x: 8, y: 8 } });
  await page.locator('[data-panel-action="inspector"]').click();
  await button(page, 'Section actions').click();
  await page.getByRole('menuitem', { name: 'Delete section', exact: true }).click();
  await expect(page.locator('.ruler-section-name')).toHaveCount(0);
  await page.locator('.inspector .panel-close').click();
  await page.locator('[data-panel-action="add"]').click();
  const dialog = page.getByRole('dialog');
  const order = await dialog
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
  expect(order).toEqual(['Close', '+ Section', '+ Cue at playhead', '+ Add reference']);
  await expect(dialog.getByRole('button', { name: '+ Cue at playhead' })).toBeDisabled();
  await expect(dialog).toContainText('Place a cue at the current playhead position.');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[data-panel-action="add"]')).toBeFocused();
  await addAction(page, '+ Section');
  await expect(page.locator('.ruler-section-name')).toHaveCount(1);
  await expect(page.locator('.inspector')).toHaveCount(0);
  await expect(page.locator('[data-panel-action="inspector"]')).toHaveClass(/has-selection/);
});
