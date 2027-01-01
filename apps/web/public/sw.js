// Runtime cache. Only retain the public app shell and immutable Next assets.
const CACHE = 'clickcue-shell-v1';
const CORE = ['/', '/studio', '/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// A cached navigation alone cannot hydrate Studio. Read the production
// document's own script and stylesheet URLs, including Next preloads.
async function assets(response) {
  if (!response?.ok || !response.headers.get('content-type')?.includes('text/html')) return [];
  const html = await response.clone().text();
  const urls = new Set();
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    if (/\bnomodule\b/i.test(tag)) continue;
    const path = tag.match(
      /\b(?:src|href)=["'](\/_next\/static\/[^"']+\.(?:css|js)(?:\?[^"']*)?)["']/i,
    )?.[1];
    if (!path) continue;
    const url = new URL(path.replaceAll('&amp;', '&'), self.location.origin);
    if (url.origin === self.location.origin && url.pathname.startsWith('/_next/static/'))
      urls.add(url.href);
  }
  const list = [...urls];
  return ['.js', '.css'].every((ext) => list.some((url) => new URL(url).pathname.endsWith(ext)))
    ? list
    : [];
}

function validAsset(response, url) {
  const type = response?.headers.get('content-type') || '';
  return (
    response?.ok &&
    (new URL(url).pathname.endsWith('.css')
      ? type.includes('text/css')
      : /javascript|ecmascript/.test(type))
  );
}

async function checkShell(cache, shell, prepare = false) {
  const urls = await assets(shell);
  if (!urls.length) return 'missing';
  for (const url of urls) {
    if (validAsset(await cache.match(url), url)) continue;
    if (!prepare) return 'missing';
    const response = await fetch(url, { cache: 'no-store', redirect: 'error' });
    if (!validAsset(response, url)) return 'missing';
    await cache.put(url, response);
  }
  return 'ready';
}

async function studioCache(prepare) {
  const cache = await caches.open(CACHE);
  if (prepare) {
    // Commit HTML only when its matching assets are present.
    const shell = await fetch('/studio', { cache: 'no-store', redirect: 'error' });
    if ((await checkShell(cache, shell, true)) !== 'ready') return 'missing';
    await cache.put('/studio', shell);
  }
  return checkShell(cache, await cache.match('/studio'));
}

self.addEventListener('message', (event) => {
  const port = event.ports[0];
  if (!port || !['check-studio', 'prepare-studio'].includes(event.data)) return;
  event.waitUntil(
    studioCache(event.data === 'prepare-studio')
      .then((status) => port.postMessage(status))
      .catch(() => port.postMessage('failed')),
  );
});

async function fallback(cache, request) {
  const page = (await cache.match(request)) || (await cache.match('/studio'));
  if (new URL(request.url).pathname === '/studio' && (await checkShell(cache, page)) !== 'ready') {
    return new Response(
      `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ClickCue offline</title><main><h1>ClickCue</h1><p>Studio is missing offline files. Reconnect, reload Studio and choose Prepare offline in Live Mode.</p><p lang="id">File offline Studio belum lengkap. Sambungkan internet, muat ulang Studio dan pilih Siapkan offline di Mode Live.</p><a href="/studio">Retry / Coba lagi</a></main></html>`,
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
  return page || (await cache.match('/')) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (/^\/assistant(?:\/|$)/.test(url.pathname)) return;
  if (url.pathname === '/mcp' || url.pathname.startsWith('/.well-known/oauth-')) return;
  // A snapshot URL must never open an unrelated offline Studio project.
  if (url.pathname.startsWith('/account/') || /^\/shared(?:\/|$)/.test(url.pathname)) return;
  const navigation = request.mode === 'navigate';
  if (!navigation && !url.pathname.startsWith('/_next/static/') && !CORE.includes(url.pathname))
    return;
  if (!navigation && request.headers.has('RSC')) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE).catch(() => null);
      if (!cache) return fetch(request);
      if (!navigation) {
        const hit = await cache.match(request);
        if (hit) return hit;
      }
      let response;
      try {
        response = await fetch(request);
      } catch (error) {
        if (navigation) return fallback(cache, request);
        throw error;
      }
      if (response.ok && !response.redirected && (!navigation || CORE.includes(url.pathname))) {
        event.waitUntil(cache.put(request, response.clone()).catch(() => undefined));
      }
      return response;
    })(),
  );
});
