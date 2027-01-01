import { test, expect, button, observeMix } from './fixtures';

test('@smoke @mobile open Studio and return to the landing page', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toContainText('Stay on beat.');
  await page.locator('.lp-header a[href="/studio"]').click();
  await expect(page.locator('main.studio')).toBeVisible();
  const title = page.getByLabel('Song title');
  if (await title.count()) await expect(title).toHaveValue('New Song');
  else await expect(page.locator('.compact-title-text')).toHaveText('New Song');
  await page.locator('.brand').click();
  await expect(page).toHaveURL('/');
});

test('@mobile switch languages and navigate the showcase by keyboard', async ({ page }) => {
  await page.goto('/');
  await page.locator('select').selectOption('id');
  await expect(page.locator('h1')).toContainText('Jaga tempo.');
  await page.locator('.lp-tabs button').nth(1).click();
  await expect(page.locator('.lp-screen img')).toHaveAttribute('src', /id\/tracks.webp$/);
  await page.locator('.lp-screen').press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.lp-screen')).toBeFocused();
  await page.reload();
  await expect(page.locator('select')).toHaveValue('id');
  await page.locator('select').selectOption('en');
  await expect(page.locator('h1')).toContainText('Stay on beat.');
});

test('@smoke @mobile find a lesson, open its player and remember progress', async ({ page }) => {
  await page.goto('/tutorial');
  const menu = page.locator('.guide-menu');
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('searchbox').fill('voice cue');
  await page.locator('nav:visible a[href="/tutorial/voice-cues"]').first().click();
  await expect(page.locator('h1')).toHaveText('Add a voice cue');
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.locator('.guide-video button').click();
  await expect(page.locator('.guide-video iframe')).toHaveAttribute(
    'src',
    /^https:\/\/www\.youtube-nocookie\.com\/embed\//,
  );
  await page.locator('.guide-read').click();
  await expect(page.locator('.guide-read')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('.guide-read')).toHaveAttribute('aria-pressed', 'true');
});

test('@mobile lesson videos follow the language and a blocked video keeps the lesson', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (r) => {
    if (/youtube|ytimg/.test(new URL(r.url()).hostname)) requests.push(r.url());
  });
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.abort());
  for (const [locale, play, watch] of [
    ['en', /^Play video/, 'Watch on YouTube'],
    ['id', /^Putar video/, 'Tonton di YouTube'],
  ] as const) {
    await page.goto('/tutorial/voice-cues');
    await page.locator('select').selectOption(locale);
    const start = page.getByRole('button', { name: play });
    await expect(start).toBeVisible();
    // The poster is local. YouTube learns nothing before play.
    expect(requests).toEqual([]);
    await start.press('Enter');
    const player = page.locator('.guide-video iframe');
    await expect(player).toBeFocused();
    await expect.poll(() => requests).toHaveLength(1);
    const query = Object.fromEntries(new URL(requests.pop()!).searchParams);
    expect(query).toMatchObject({ hl: locale, cc_lang_pref: locale, cc_load_policy: '1' });
    await expect(page.getByRole('link', { name: watch })).toBeVisible();
    await expect(page.locator('.guide-steps li').first()).toBeVisible();
  }
});

test('@mobile demo loads only on play, reuses audio and hands off to video', async ({ page }) => {
  const mix = await observeMix(page);
  const audio: string[] = [];
  page.on('request', (r) => {
    if (/\.(mcue|wav)$/.test(r.url())) audio.push(new URL(r.url()).pathname);
  });
  await page.goto('/');
  await expect(page.locator('.demo-play')).toBeVisible();
  expect(audio).toEqual([]);
  await page.locator('.lp-actions button').click();
  await expect(page.locator('.demo-clock')).toHaveText(/^0:0[1-9] \/ 0:24$/);
  await expect(page.locator('.demo-labels button')).toHaveCount(3);
  for (const track of await page.locator('.demo-labels button').all()) {
    await track.click();
    await expect(track).toHaveAttribute('aria-pressed', 'true');
    await track.click();
    await expect(track).toHaveAttribute('aria-pressed', 'false');
  }
  await button(page, 'Replay from start').click();
  await page.locator('.demo-play').click();
  await expect(page.locator('.demo-play')).toHaveAccessibleName('Play demo');
  await page.locator('.demo-play').click();
  await page.locator('.guide-video button').click();
  await expect(page.locator('.demo-play')).toHaveAccessibleName('Play demo');
  await expect(page.locator('iframe')).toHaveCount(1);
  await page.locator('.demo-play').click();
  await expect.poll(mix).toHaveLength(4);
  await page.locator('.lp-header a[href="/studio"]').click();
  await expect(page.locator('main.studio')).toBeVisible();
  const title = page.getByLabel('Song title');
  if (await title.count()) await expect(title).toBeVisible();
  else await expect(page.locator('.compact-title-btn')).toBeVisible();
  await expect.poll(mix).toEqual([]);
  expect(audio.sort()).toEqual(['/demo/sound-check.mcue', '/demo/stage-drums.wav']);
});

test('@mobile keep language and progress during navigation when storage is blocked', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage blocked', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await page.locator('.lp-language select').selectOption('id');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await page.locator('.lp-footer a[href="/tutorial"]').click();
  await expect(page.locator('h1')).toHaveText('Panduan ClickCue');
  await page.locator('.guide-start .primary').click();
  const mark = page.getByRole('button', { name: 'Tandai sudah dibaca' });
  await mark.click();
  await expect(page.locator('.guide-read')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.guide-pager a').first().click();
  await expect(page.locator('.guide-start .primary')).toContainText('Lanjut belajar');
  await page.locator('.guide-header a[href="/studio"]').click();
  await expect(page.locator('main.studio')).toBeVisible();
  const select = page.locator('.lang-toggle select');
  if (await select.count()) await expect(select).toHaveValue('id');
  else {
    await page.locator('.compact-more').click();
    await expect(page.getByRole('dialog').locator('select')).toHaveValue('id');
    await page.keyboard.press('Escape');
  }
});
