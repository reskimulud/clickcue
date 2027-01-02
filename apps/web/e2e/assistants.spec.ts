import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { button, expect, test } from './fixtures';

const client = 'https://arranger.example.test/client.json';
const callback = 'https://arranger.example.test/finish';
const query = new URLSearchParams({
  client_id: client,
  redirect_uri: callback,
  scope: 'songs:read drafts:write',
  sig: 'fixture',
}).toString();
const connect = '/assistant/connect?' + query;
const songs = [
  { id: 'one', title: 'Sound Check', head: 'v1' },
  { id: 'two', title: 'Second Set', head: 'v2' },
];
const enabled =
  process.env.ACCOUNT_API_ORIGIN &&
  process.env.STUDIO_SYNC === 'true' &&
  process.env.STUDIO_MCP === 'true';

async function mock(page: Page, request = { client, callback, query }) {
  const { client, callback, query } = request;
  const app = { client, name: 'Setlist Helper', drafts: true, speech: true };
  const user = { id: 'owner', email: 'artist@example.test' };
  const state = {
    app,
    signedIn: true,
    fail: false,
    selected: [] as string[],
    requests: [] as string[],
    drafts: false,
    speech: false,
  };
  await page.route('**/account/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.slice('/account/'.length);
    const body = req.postDataJSON();
    const ok = (json: unknown) => route.fulfill({ json });
    if (path === 'get-session') return ok(state.signedIn ? { user } : null);
    if (path === 'assistants/request') {
      expect(body).toEqual({ oauth_query: query });
      return ok(app);
    }
    if (path === 'assistants/sign-in') {
      expect(body).toEqual({ oauth_query: query });
      return ok({ url: 'https://accounts.google.com/select' });
    }
    expect(req.headers()['x-clickcue-account']).toBe(user.id);
    if (path === 'projects') return ok(songs);
    if (path === 'oauth2/consent') {
      expect(body.oauth_query).toBe(query);
      state.requests.push(body.scope ?? 'denied');
      return ok({ url: callback + (body.accept ? '?code=fixture' : '?error=access_denied') });
    }
    if (path === 'assistants' && body) {
      if (state.fail) return route.fulfill({ status: 409, json: { code: 'ACCOUNT_CHANGED' } });
      expect(body.client).toBe(client);
      state.selected = body.songs;
      state.drafts = body.drafts;
      state.speech = body.speech;
      state.requests.push('saved');
      return ok({ id: 'grant' });
    }
    if (path === 'assistants')
      return ok(
        state.selected.length
          ? [
              {
                ...app,
                id: 'grant',
                songs: songs.filter((s) => state.selected.includes(s.id)).map((s) => s.title),
                drafts: state.drafts,
                speech: state.speech,
                characters: 1200,
                expiresAt: '2030-06-04T18:00:00Z',
              },
            ]
          : [],
      );
    if (path === 'assistants/grant/delete') {
      state.selected = [];
      return ok({ success: true });
    }
    throw new Error('Unexpected account route');
  });
  await page.route(callback + '*', (route) => {
    expect(route.request().headers().referer).toBeUndefined();
    state.requests.push('returned');
    return route.fulfill({ contentType: 'text/html', body: '<title>Returned</title>' });
  });
  return state;
}

async function scan(page: Page, selector: string) {
  const scan = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(scan.violations.map((v) => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
}

test('the connect route refuses framing, indexing and referrers', async ({ page }) => {
  const response = await page.goto('/assistant/connect');
  const headers = response!.headers();
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-robots-tag']).toContain('noindex');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(
    page.getByText(enabled ? /invalid or expired/ : /unavailable on this site/),
  ).toBeVisible();
});

if (enabled) {
  test('@mobile @a11y OpenCode shows its requesting host and returns to the local app', async ({
    page,
    isMobile,
  }, info) => {
    const client = 'https://opencode.ai/oauth/opencode/client.json';
    const callback = 'http://127.0.0.1:49152/callback';
    const params = new URLSearchParams(query);
    params.set('client_id', client);
    params.set('redirect_uri', callback);
    params.set('code_challenge_method', 'S256');
    params.set('code_challenge', 'a'.repeat(43));
    const state = await mock(page, { client, callback, query: params.toString() });
    state.app.name = 'opencode';
    await page.goto('/assistant/connect?' + params);
    if (isMobile) await page.locator('.lang-toggle select').selectOption('id');
    await expect(page.locator('.connect-identity strong')).toHaveText('opencode.ai');
    await expect(page.locator('.connect-identity')).toContainText(
      isMobile ? 'Domain yang meminta akses' : 'Requesting domain',
    );
    await expect(page.locator('.connect-identity')).not.toContainText(/Verified|terverifikasi/i);
    const local = page.locator('.connect-warning').filter({ hasText: '127.0.0.1:49152' });
    await expect(local).toContainText(isMobile ? 'aplikasi lokal' : 'local app');
    await expect(local.locator('svg')).toBeVisible();
    const song = page.getByRole('checkbox', { name: 'Sound Check' });
    await expect(song).not.toBeChecked();
    if (isMobile) await song.tap();
    else await song.press('Space');
    await scan(page, 'main');
    await info.attach('opencode-consent', {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    });
    const allow = button(page, isMobile ? 'Izinkan akses' : 'Allow access');
    if (isMobile) await allow.tap();
    else await allow.press('Enter');
    await expect(page).toHaveURL(callback + '?code=fixture');
    expect(state.requests).toEqual(['songs:read', 'saved', 'returned']);
  });
  for (const id of [false, true])
    test(
      '@mobile @a11y approve, reconnect, deny and disconnect in ' + (id ? 'Indonesian' : 'English'),
      async ({ page, isMobile }, info) => {
        const state = await mock(page);
        await page.goto(connect);
        if (id) await page.locator('.lang-toggle select').selectOption('id');
        const allow = button(page, id ? 'Izinkan akses' : 'Allow access');
        const first = page.getByRole('checkbox', { name: 'Sound Check' });
        const second = page.getByRole('checkbox', { name: 'Second Set' });
        const draft = page.getByRole('checkbox', { name: id ? /Kirim draf/ : /Send drafts/ });
        const speech = page.getByRole('checkbox', { name: id ? /Buat suara/ : /Generate speech/ });
        await expect(page.getByText('Setlist Helper')).toBeVisible();
        await expect(page.locator('.connect-owner-avatar')).toHaveText('A');
        await expect(page.locator('.connect-identity strong')).toHaveText('arranger.example.test');
        await expect(page.locator('.connect-identity')).toContainText(
          id ? 'Domain yang meminta akses' : 'Requesting domain',
        );
        await expect(page.locator('.connect-identity')).not.toContainText(
          /Verified|terverifikasi/i,
        );
        await expect(page.locator('.connect-warning svg')).toBeVisible();
        await expect(allow).toBeDisabled();
        await expect(first).not.toBeChecked();
        await expect(speech).toBeDisabled();
        await first.press('Space');
        await page.keyboard.press('Tab');
        await expect(second).toBeFocused();
        if (isMobile) await second.tap();
        else await second.press('Space');
        await draft.press('Space');
        await speech.press('Space');
        await draft.uncheck();
        await expect(speech).not.toBeChecked();
        await draft.check();
        await speech.check();
        await scan(page, 'main');
        await info.attach('consent', {
          body: await page.screenshot({ fullPage: true }),
          contentType: 'image/png',
        });
        await allow.press('Enter');
        await expect(page).toHaveURL(callback + '?code=fixture');
        expect(state.requests).toEqual(['songs:read drafts:write', 'saved', 'returned']);
        expect(state.selected).toEqual(['one', 'two']);
        expect(state.speech).toBe(true);
        const manage = async () => {
          await page.goto('/studio');
          await button(page, id ? 'Akun' : 'Account').press('Enter');
          await button(page, id ? 'Asisten' : 'Assistants').press('Enter');
          await expect(page.locator('.assistant-list time')).toContainText('2030');
        };
        await manage();
        await expect(page.locator('.assistant-list')).toContainText(
          id ? '3.800 / 5.000' : '3,800 / 5,000',
        );
        await expect(page.locator('.assistant-list .assistant-tile')).toHaveText('S');
        await expect(page.locator('.assistant-list .assistant-info')).toBeVisible();
        await expect(page.locator('.assistant-list .assistant-info svg')).toBeVisible();
        await expect(page.locator('.assistant-list dt')).toHaveText(
          id ? ['Izin', 'Akses lagu', 'Kedaluwarsa'] : ['Permissions', 'Song access', 'Expires'],
        );
        const quota = page.locator('.assistant-list').getByRole('progressbar', {
          name: id ? 'Kuota suara' : 'Speech quota',
        });
        await expect(quota).toHaveAttribute('max', '5000');
        await expect(quota).toHaveAttribute('value', '3800');
        await scan(page, '.account-page');
        await info.attach('connections', {
          body: await page.locator('.assistant-list').screenshot(),
          contentType: 'image/png',
        });
        await page.goto(connect);
        await expect(allow).toBeDisabled();
        for (const field of [first, second, draft, speech]) await expect(field).not.toBeChecked();
        await second.check();
        await allow.click();
        await expect(page).toHaveURL(callback + '?code=fixture');
        expect(state.selected).toEqual(['two']);
        expect(state.requests.slice(-3)).toEqual(['songs:read', 'saved', 'returned']);
        expect(state.speech).toBe(false);
        await page.goto(connect);
        await button(page, id ? 'Tolak' : 'Deny').press('Enter');
        await expect(page).toHaveURL(callback + '?error=access_denied');
        expect(state.requests.slice(-2)).toEqual(['denied', 'returned']);
        expect(state.selected).toEqual(['two']);
        await manage();
        await expect(page.locator('.assistant-list')).not.toContainText('Sound Check');
        await page.getByRole('button', { name: /arranger.example.test/ }).press('Enter');
        await expect(
          page.locator('.assistant-list').getByRole('heading', { level: 2 }),
        ).toBeFocused();
        await expect(page.locator('.assistant-list')).toContainText(
          id ? 'Tidak ada asisten' : 'No connected assistants',
        );
        expect(state.selected).toEqual([]);
      },
    );
  test('optional capabilities stay hidden and a failed save never forwards a code', async ({
    page,
  }) => {
    const state = await mock(page);
    state.fail = true;
    state.app.drafts = false;
    await page.goto(connect);
    await expect(page.getByRole('checkbox')).toHaveCount(2);
    await page.getByLabel('Sound Check').check();
    await button(page, 'Allow access').click();
    await expect(page.locator('.connect-card').getByRole('alert')).toContainText('account changed');
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page).toHaveURL(connect);
    expect(state.requests).toEqual(['songs:read']);
  });
  test('sign-in requires separate account consent and grants nothing', async ({ page }) => {
    const state = await mock(page);
    state.signedIn = false;
    await page.route('https://accounts.google.com/select', (route) =>
      route.fulfill({ body: 'fixture' }),
    );
    await page.goto(connect);
    const login = button(page, 'Continue with Google');
    await expect(login).toBeDisabled();
    await expect(page.locator('.account-notice li').first()).toBeHidden();
    await page.locator('summary').click();
    await expect(page.getByText(/cannot erase data/)).toBeVisible();
    expect(await page.locator('.account-notice li').count()).toBeGreaterThanOrEqual(3);
    await page.getByRole('checkbox').check();
    await login.click();
    await expect(page).toHaveURL('https://accounts.google.com/select');
    expect(state.requests).toEqual([]);
  });
} else
  test('disabled assistants never fetch a signed request', async ({ page }) => {
    const calls: string[] = [];
    page.on('request', (req) => {
      if (new URL(req.url()).pathname.startsWith('/account/')) calls.push(req.method());
    });
    await page.goto(connect);
    await expect(page.getByText(/unavailable on this site/)).toBeVisible();
    expect(calls).toEqual([]);
  });
