# Local development

Install Node.js 26 with npm. From the repository root, install dependencies once and start both apps.

```sh
npm ci
npm run dev
```

Open [Studio](http://localhost:3000/studio) and check [API health](http://localhost:3001/health). Press **Ctrl+C** to stop both. For daily use, run **`npm run dev`**. The editor works with no env files, database, Caddy or Google credentials.

The [launcher](../scripts/dev.mjs) sets both origins, the API port, CORS and the Next.js account proxy. It waits for the ClickCue API health check before starting Next.js. The local HTTP proxy connects directly to `127.0.0.1:3001` even when `localhost` resolves to IPv6 first. Keep using `localhost` for Studio and the Google callback.

The launcher prints `[api] Generating Prisma Client...` and runs generation directly in your terminal. If it stops there, press **Ctrl+C** and run `npm run db:generate -w @clickcue/api` to isolate Prisma. The one-minute [API health](http://127.0.0.1:3001/health) timeout starts only after `[api] Prisma Client ready`. If that times out, run `npm run dev:api` alone to check the NestJS output. Stop it before restarting `npm run dev`.

No web env file or root `.env` is needed. Remove any old local account overrides in `apps/web/.env.local` before building for deployment. Keep secrets only in **`apps/api/.env`**. Restart the command after editing it.

## Optional Studio accounts

### 1. Create a database

Start PostgreSQL 17 and create a dedicated local database. On Windows you can use Laragon's database manager. If you already have a local role and password, create `clickcue_dev` with that role as owner and skip to step 2.

To create both from the Laragon terminal, adjust the port and administrator name as needed.

```powershell
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

At the PostgreSQL prompt, set a password when prompted by `\password`.

```sql
CREATE ROLE clickcue LOGIN;
\password clickcue
CREATE DATABASE clickcue_dev OWNER clickcue;
\q
```

### 2. Configure Google OAuth and Better Auth

In Google Cloud, create an OAuth client of type **Web application**. Add your Google account as a test user if the consent screen is in testing. Register the first row for everyday development. Add the second row to the same client if you also use HTTPS.

| Command | Authorized JavaScript origin | Authorized redirect URI |
| --- | --- | --- |
| `npm run dev` | `http://localhost:3000` | `http://localhost:3000/account/callback/google` |
| `npm run dev:https` | `https://localhost:3443` | `https://localhost:3443/account/callback/google` |

Use the exact host and port shown. The browser calls the Studio origin. Next.js forwards `/account/*` to Better Auth in NestJS. Google sign-in requests `openid` and `email`.

Generate a random signing secret with Node.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Create **`apps/api/.env`** or edit its existing entries. Replace all four placeholders. URL-encode special characters in the database password.

```dotenv
DATABASE_URL=postgresql://clickcue:ENCODED_PASSWORD@127.0.0.1:5432/clickcue_dev
AUTH_SECRET=GENERATED_SECRET
GOOGLE_OAUTH_CLIENT_ID=YOUR_WEB_CLIENT_ID
GOOGLE_OAUTH_CLIENT_SECRET=YOUR_WEB_CLIENT_SECRET
```

### 3. Start development

```sh
npm run dev
```

When `DATABASE_URL` is set, the [API setup](../apps/api/dev.ts) runs `prisma migrate deploy` before starting either server. It applies pending migrations, including the Better Auth tables, and stops on failure. The API generates Prisma Client before entering watch mode. Restart after pulling migrations. There is no separate migration command for everyday development.

Use a dedicated local database on `localhost`, `127.0.0.1` or `[::1]`. The launcher accepts the `schema` and `sslmode` query parameters. Check for an exported `DATABASE_URL` if the wrong database is selected. Shell settings take precedence over the file. Leave the URL empty to skip migrations and work without accounts.

With all four settings present and a signing secret of at least 32 characters, [session lookup](http://localhost:3000/account/get-session) returns `null` when signed out. Open Studio, review consent, sign in and sign out. If the sign-in button is missing, check the four settings and restart. A Google redirect mismatch usually means the callback was registered for a different origin.

## Optional song sync

With accounts configured, set `SYNC_ENABLED=true` in `apps/api/.env` and restart `npm run dev`. The launcher enables both the project API and the Studio controls on localhost. The same setting works with `npm run dev:https`. No additional setup or web variables are needed.

Open **Account → Library → Set up sync** in Studio. Review which data leaves your device, then choose **Sync this song**. Repeat only for songs you want to sync. The active song card shows the sync status. Open **Manage sync** to retry, stop syncing or delete the cloud copy. Stopping keeps the cloud copy. Deleting it also deletes its history. Both actions keep the local song.

Use a test account. Stop playback and return to the editor. In **Account → Library**, find the song under **Cloud songs** and choose **Open song**. Check the saved time and download a local `.mcue` backup before replacing the open song. For a newer cloud version, choose **Review versions** to check the timestamp before **Load update**.

If two devices edited the song, open **Review versions**. Choose **Keep mine** to publish the open version, **Use theirs** to load the cloud version, or **Keep both** to continue editing a separate synced song. Use **Version history → Restore as copy** to recover either version with its cue audio. The copy stays local until you enable sync for it. Reconnect any missing reference recording with the same file, even if you renamed it.

Keep sync disabled on public deployments. See the [sync design](cloud/sync.md).

## Optional snapshot links

After setting up sync, set `SHARING_ENABLED=true` in `apps/api/.env` and restart `npm run dev`. The launcher enables the [link API](cloud/sharing.md#snapshot-api) and the Studio controls together. Leave sharing disabled in production.

1. Open a demo song, sign in and sync it. Choose **Song actions → Share this song**. Resolve any conflict first.
2. Check the stored version, including cue text and reference file names. Pick an expiry and create a link. Copy it before closing the dialog.
3. Open the link in a private window on the same computer. Localhost links only reach this server on your machine. Preview without signing in, download a separate `.mcue` or open a copy with a new ID. Save a backup first if Studio already has a song.
4. Revoke the link in the original window. Reload the shared page to verify it no longer opens. Saved copies remain usable. Never include links in reports or screenshots.

## Optional MCP discovery

After setting up accounts and sync, set `MCP_ENABLED=true` in `apps/api/.env` and restart `npm run dev`. The launcher uses the same database, API and Studio origin. No extra server or provider key is needed.

- Open [protected resource metadata](http://localhost:3000/.well-known/oauth-protected-resource/mcp) and [authorization server metadata](http://localhost:3000/.well-known/oauth-authorization-server/account). The advertised resource should be `http://localhost:3000/mcp` and the issuer should be `http://localhost:3000/account`.
- An anonymous request to [the MCP endpoint](http://localhost:3000/mcp) returns HTTP 401 and a discovery challenge. For optional HTTPS use port 3443 and `https` throughout.
- Start a connection from a test assistant. Only a signed request opens the consent form on `/assistant/connect`. Check the domain, choose synced songs and allow or deny access. Reconnecting starts with no songs selected. Open **Account → Assistants** in Studio to check permissions, expiry or disconnect.
- For OpenCode, configure `clickcue` as a remote MCP server at the Studio origin plus `/mcp`. Leave the client ID and redirect URI unset so OpenCode uses its metadata document. Run `opencode mcp auth clickcue` and open the browser on the same computer. Check the verified domain `opencode.ai` and the local callback before approving. If the CLI times out, start a fresh login. Never share the authorization URL.
- Use `list_songs` and `read_song` to check that only selected songs are visible. Song text leaves ClickCue when an assistant reads it. Use synthetic data.
- To test proposals, set `MCP_DRAFTS_ENABLED=true` in the API file and restart. Reconnect with a client that requests draft access and approve it. Send `propose_changes` with the song ID, version and changes. Check the waiting draft via `read_song` or the [owner API](cloud/assistants.md#connection-api). The saved version stays the same.
- Stop playback in the Studio editor and open **Song actions → Review assistant drafts** for the synced song. Compare the app domain, version, expiry, timing and cue changes. Reject a draft or accept it and use **Undo** in the editor. Refresh to look for a replacement.
- Leave `MCP_SPEECH_ENABLED=false` for draft review without paid requests. Studio voice generation works independently.
- To try assistant speech, set `GOOGLE_TTS_API_KEY`, `MCP_DRAFTS_ENABLED=true` and `MCP_SPEECH_ENABLED=true` in `apps/api/.env`, restart `npm run dev` and approve both choices on a new connection. New voices may incur [Google charges](cloud/assistants.md#limits-logs-and-cost). Each grant allows 5,000 characters. `MCP_SPEECH_RATE_LIMIT` defaults to 6 new batches per account per minute. Studio and assistants share `TTS_DAILY_CHAR_LIMIT`. Automated tests use a fake provider.
- Use the [browser tests](testing.md#studio-accounts) without credentials or the [database tests](testing.md#account-database-checks) with the official MCP client. Keep all switches off in production.

Set `MCP_ENABLED=false` and restart to disable [assistant access](cloud/assistants.md#connection-api) while keeping sync and playback available.

## Optional HTTPS with Caddy

Install [Caddy 2](https://caddyserver.com/download) on PATH. On Windows, put `caddy.exe` in a directory on PATH and reopen PowerShell. Run `npm run dev:https`. On first launch, run `caddy trust` in a second terminal under the same user while Caddy is running. This installs Caddy's local root certificate. Approve the OS prompt on your development machine and restart the browser and dev command.

Open [HTTPS Studio](https://localhost:3443/studio) or [API health](https://localhost:3444/health). Use the same API env file. Next.js uses the system CA store. Keep TLS verification enabled. If Node cannot find the trusted root with default Windows storage, set `$env:NODE_EXTRA_CA_CERTS = "$env:APPDATA\Caddy\pki\authorities\local\root.crt"` before starting HTTPS.

[Caddyfile.local](../Caddyfile.local) uses loopback ports 3443 and 3444 for HTTPS, 3000 and 3001 for the apps and 2019 for administration. Ports 80 and 443 remain available to Laragon. Ctrl+C stops all three services.

Browser storage belongs to each origin. Export projects as `.mcue` before switching between HTTP and HTTPS to carry them over. The originals remain at the old address.

## Optional voice generation and production boundaries

Set `GOOGLE_TTS_API_KEY` in the API file for voice generation. See the [API example](../apps/api/.env.example) for additional settings. Local login needs no TTS key, Redis or scheduled cleanup secret.

The HTTP account exception applies only to the local development ports. For Vercel, Docker and VPS deployments, use [HTTPS origins, secure cookies and a migration step before deployment](cloud/accounts.md#database-deployment). Keep account credentials out of preview deployments. The production `Caddyfile` and root `.env` belong to Docker Compose.
