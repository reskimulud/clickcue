import { expect, type Page } from '@playwright/test';

export function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

const titleInput = (page: Page) =>
  page.locator('input[aria-label="Song title"], input[aria-label="Judul lagu"]');

export async function expectTitle(page: Page, value: string | RegExp) {
  const input = titleInput(page);
  if (await input.count()) await expect(input).toHaveValue(value);
  else await expect(page.locator('.compact-title-text')).toHaveText(value);
}

export async function setTitle(page: Page, value: string) {
  if (
    await page
      .locator('.compact-title-btn')
      .isVisible()
      .catch(() => false)
  ) {
    await page.locator('.compact-title-btn').click();
    await page.getByLabel(/Song title|Judul lagu/).fill(value);
    await page.getByRole('dialog').locator('.command-close').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  } else {
    await titleInput(page).fill(value);
  }
}

export async function addAction(page: Page, name: string) {
  const direct = button(page, name);
  if (await direct.isVisible().catch(() => false)) {
    await direct.click();
    return;
  }
  const add = page.locator('[data-panel-action="add"]');
  if (await add.isVisible().catch(() => false)) await add.click();
  await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

export async function ensureInspector(page: Page) {
  const inspector = page.locator('.inspector');
  if (await inspector.isVisible().catch(() => false)) return;
  const compact = page.locator('[data-panel-action="inspector"]');
  if (await compact.count()) await compact.click();
  else await page.locator('.transport .inspector-toggle').click();
  await expect(inspector).toBeVisible();
}

export async function openTools(page: Page) {
  if (
    await page
      .locator('.tools-panel')
      .isVisible()
      .catch(() => false)
  )
    return;
  await page.locator('[data-panel-action="tools"]').click();
  await expect(page.locator('.tools-panel')).toBeVisible();
}

export async function closeTools(page: Page) {
  if (
    !(await page
      .locator('.tools-panel')
      .isVisible()
      .catch(() => false))
  )
    return;
  await page.locator('.tools-panel .panel-close').click();
  await expect(page.locator('.tools-panel')).toHaveCount(0);
}

// Short, distinct PCM pulses avoid large fixtures and exercise real WAV decoding.
