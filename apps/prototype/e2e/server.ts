import { randomBytes } from 'node:crypto';
import { createServer, request } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { toNodeHandler } from 'better-auth/node';
import { createAccounts } from '../src/accounts';
import { fakeGoogle, googleClient } from '../tests/google';

// Serves accounts and the production Studio build from one origin, the way a
// route handler or a rewrite in the web app would.
const port = 3178;
const studioPort = 3177;

async function start() {
  globalThis.fetch = fakeGoogle;
  const auth = await createAccounts({
    database: new DatabaseSync(':memory:'),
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
