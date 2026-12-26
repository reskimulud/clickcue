import { AxeBuilder } from '@axe-core/playwright';
import { test, expect, studio, enterLive } from './fixtures';

test('@a11y @mobile check public pages, dialog, editor and live mode', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  async function scan(name: string) {
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const issues = result.violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.map((n) => n.target),
    }));
    if (issues.length) {
      console.log(name, JSON.stringify(issues));
      await testInfo.attach(name, {
        body: JSON.stringify(result.violations, null, 2),
        contentType: 'application/json',
      });
    }
    expect.soft(issues, name).toEqual([]);
  }
  await page.goto('/');
  await scan('landing');
  await page.locator('.lp-screen').click();
  await scan('dialog');
  await page.goto('/tutorial');
  await scan('tutorial');
  await page.goto('/tutorial/introduction');
  await scan('lesson');
  await studio(page);
  await scan('editor');
  await enterLive(page);
  await scan('live');
});
