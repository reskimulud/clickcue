import { randomBytes } from 'node:crypto';
import { createServer, request } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node';
import { assistantResource, createAccounts } from '../src/accounts';
import { assistantHandler } from '../src/assistantTools';
import { fakeSpeak, fetchClientMetadataResource } from '../tests/assistant';
import { fakeGoogle, googleClient } from '../tests/google';
import { bundle } from './bundle';

// Serves accounts and the production Studio build from one origin, the way a
// route handler or a rewrite in the web app would.
const port = 3178;
const studioPort = 3177;

const baseURL = `http://127.0.0.1:${port}`;

// Studio would open these in a dialog or as a static route. No other site may
// put them in a frame, because a hidden click could then allow something.
const [sharedScript, sharedStyles] = bundle('sharedPage.tsx');
const [assistantScript, assistantStyles] = bundle('assistantPage.tsx');
const page = (title: string, name: string) => `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer">
<title>${title} · ClickCue</title><link rel="stylesheet" href="/${name}.css"></head>
<body><div id="root"></div><script src="/${name}.js"></script></body></html>`;
const files: Record<string, [string, string]> = {
  '/shared': ['text/html', page('Shared song', 'shared')],
  '/shared.js': ['text/javascript', sharedScript],
  '/shared.css': ['text/css', sharedStyles],
  '/assistant/connect': ['text/html', page('Connect an assistant', 'assistant')],
  '/assistant/review': ['text/html', page('Drafts', 'assistant')],
  '/assistant/connections': ['text/html', page('Connected assistants', 'assistant')],
  '/assistant.js': ['text/javascript', assistantScript],
  '/assistant.css': ['text/css', assistantStyles],
};
const TABLES = ['project', 'revision', 'clip', 'draft', 'speech', 'assistant'];

async function start() {
  globalThis.fetch = fakeGoogle;
  const database = new DatabaseSync(':memory:');
  const auth = await createAccounts({
    database,
    baseURL,
    secret: randomBytes(32).toString('hex'),
    google: googleClient,
    assistants: { fetchClientMetadataResource },
  });
  const accounts = toNodeHandler(auth);
  const options = { speak: fakeSpeak, log: () => undefined };
  const tools = toNodeHandler(assistantHandler(auth, assistantResource(baseURL), options));

  createServer(async (incoming, outgoing) => {
    const { pathname } = new URL(incoming.url!, baseURL);
    if (pathname === '/mcp') {
      void tools(incoming, outgoing);
      return;
    }
    if (pathname.startsWith('/account/') || pathname.startsWith('/.well-known/oauth-')) {
      void accounts(incoming, outgoing);
      return;
    }
    // Workers share this database. Compare all rows belonging to the signed-in account.
    if (pathname === '/test/stored') {
      try {
        const session = await auth.api.getSession({ headers: fromNodeHeaders(incoming.headers) });
        if (!session) {
          outgoing.writeHead(401).end();
          return;
        }
        const rows = TABLES.map((name) => {
          const owner =
            name === 'project' || name === 'assistant'
              ? 'userId = ?'
              : 'projectId IN (SELECT id FROM project WHERE userId = ?)';
          return database
            .prepare(`SELECT * FROM "${name}" WHERE ${owner} ORDER BY id`)
            .all(session.user.id);
        });
        outgoing.end(JSON.stringify(rows));
      } catch {
        outgoing.writeHead(500).end();
      }
      return;
    }
    // Lets a test reach the end of one link without waiting for days.
    if (pathname.startsWith('/test/expire/')) {
      const id = pathname.split('/').at(-1)!;
      database.prepare('update share set expiresAt = ? where id = ?').run('2020-01-01', id);
      outgoing.end();
      return;
    }
    const file = files[pathname];
    if (file) {
      const headers = {
        'Content-Type': `${file[0]}; charset=utf-8`,
        'Content-Security-Policy': "frame-ancestors 'none'",
      };
      outgoing.writeHead(200, headers).end(file[1]);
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
