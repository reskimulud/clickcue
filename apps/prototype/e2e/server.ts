import { randomBytes } from 'node:crypto';
import { createServer, request } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { toNodeHandler } from 'better-auth/node';
import { createAccounts } from '../src/accounts';
import { fakeGoogle, googleClient } from '../tests/google';
import { bundle } from './bundle';

// Serves accounts and the production Studio build from one origin, the way a
// route handler or a rewrite in the web app would.
const port = 3178;
const studioPort = 3177;

// The page behind a share link. The web app would serve it as a static route.
const [script, styles] = bundle('sharedPage.tsx');
const sharedPage = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer">
<title>Shared song · ClickCue</title><link rel="stylesheet" href="/shared.css"></head>
<body><div id="root"></div><script src="/shared.js"></script></body></html>`;
const files: Record<string, [string, string]> = {
  '/shared': ['text/html', sharedPage],
  '/shared.js': ['text/javascript', script],
  '/shared.css': ['text/css', styles],
};

async function start() {
  globalThis.fetch = fakeGoogle;
  const database = new DatabaseSync(':memory:');
  const auth = await createAccounts({
    database,
    baseURL: `http://127.0.0.1:${port}`,
    secret: randomBytes(32).toString('hex'),
    google: googleClient,
  });
  const accounts = toNodeHandler(auth);

  createServer((incoming, outgoing) => {
    if (incoming.url?.startsWith('/account/')) {
      void accounts(incoming, outgoing);
      return;
    }
    // Lets a test reach the end of one link without waiting for days.
    if (incoming.url?.startsWith('/test/expire/')) {
      const id = incoming.url.split('/').at(-1)!;
      database.prepare('update share set expiresAt = ? where id = ?').run('2020-01-01', id);
      outgoing.end();
      return;
    }
    const file = files[incoming.url ?? ''];
    if (file) {
      outgoing.writeHead(200, { 'Content-Type': `${file[0]}; charset=utf-8` }).end(file[1]);
      return;
    }
    const { method, url, headers } = incoming;
    const studio = request(
      { host: '127.0.0.1', port: studioPort, method, path: url, headers },
      (response) => {
        outgoing.writeHead(response.statusCode ?? 502, response.headers);
        response.pipe(outgoing);
      },
    );
    studio.on('error', () => outgoing.writeHead(502).end());
    incoming.pipe(studio);
  }).listen(port, '127.0.0.1');
}

void start();
