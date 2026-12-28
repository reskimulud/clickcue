# Local development

Use Node.js 26, npm and [Caddy 2](https://caddyserver.com/download). On Windows, put `caddy.exe` in a directory on PATH and open a new PowerShell window. Run these commands from the repository root.

## First run

```powershell
caddy version
npm ci
npm run dev
```

Leave the command running. In a second terminal under the same user account, run this command once.

```powershell
caddy trust
```

This adds Caddy's local root certificate to your trust store. Approve the OS prompt for your own development machine. Never share the CA private key. Restart the browser and restart `npm run dev` so Next.js picks up the trusted certificate. The launcher enables Node's system CA support for the web process. Keep TLS verification enabled.

## Daily use

Run **`npm run dev`**. Open [Studio](https://localhost:3443/studio) when both apps are ready. If you see a 502 during startup, wait for Next.js and NestJS to finish starting and reload. Press **Ctrl+C** in that terminal to stop all three processes. No separate Caddy command or port edits are needed.

| Service | Browser URL | Internal listener |
| --- | --- | --- |
| Next.js | https://localhost:3443/studio | HTTP 3000 |
| NestJS | https://localhost:3444/health | HTTP 3001 |

[Caddyfile.local](../Caddyfile.local) listens on loopback and leaves ports 80 and 443 free for Laragon. Keep port 2019 free for Caddy's local admin API. The [launcher](../scripts/dev.mjs) sets `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_API_URL`, `WEB_ORIGIN` and the API `PORT` for these commands. The root `.env` and production `Caddyfile` belong to Docker Compose.

- **Without Caddy**, run `npm run dev:http` and open http://localhost:3000/studio. The API uses http://localhost:3001. This mode disables accounts even when the files below are configured.
- **Moving from HTTP to HTTPS** changes the browser's storage origin. Export local projects as `.mcue` from the old Studio first, then import them at the new URL. The old projects remain at their original address.
- **Voice generation** needs `GOOGLE_TTS_API_KEY` in `apps/api/.env`. You can use the editor without a voice key, a database or Google sign-in.

## Optional Studio accounts on Windows

### 1. Create a local PostgreSQL database

Start PostgreSQL 17 in Laragon. Use the Laragon terminal if `psql` is missing from PATH. Adjust the port and administrator name to match your installation.

```powershell
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

At the PostgreSQL prompt, create a role and set its password interactively.

```sql
CREATE ROLE clickcue LOGIN;
\password clickcue
CREATE DATABASE clickcue_dev OWNER clickcue;
\q
```

### 2. Configure Google and Better Auth

Create an OAuth client of type **Web application** in Google Cloud. For a consent screen in testing, add your Google account as a test user. Use the following exact values.

| Google setting | Value |
| --- | --- |
| Authorized JavaScript origin | `https://localhost:3443` |
| Authorized redirect URI | `https://localhost:3443/account/callback/google` |

Next.js proxies `/account/*` to NestJS over HTTPS. Better Auth runs in NestJS and uses the Studio origin for the callback and secure cookies. The Google client needs the `openid` and `email` scopes.

Create the API file if missing, then generate an independent signing secret locally.

```powershell
if (!(Test-Path apps/api/.env)) { Copy-Item apps/api/.env.example apps/api/.env }
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Edit the matching entries in **`apps/api/.env`**. Replace the placeholders and URL-encode special characters in the database password.

```dotenv
DATABASE_URL=postgresql://clickcue:ENCODED_PASSWORD@127.0.0.1:5432/clickcue_dev
AUTH_SECRET=GENERATED_SECRET
GOOGLE_OAUTH_CLIENT_ID=YOUR_WEB_CLIENT_ID
GOOGLE_OAUTH_CLIENT_SECRET=YOUR_WEB_CLIENT_SECRET
ACCOUNT_ORIGIN=https://localhost:3443
```

Keep these values in the API workspace. `CRON_SECRET` is optional for local login. Use a separate random secret for [scheduled cleanup](cloud/accounts.md). Keep local env files out of Git.

Add only the proxy origin to **`apps/web/.env.development.local`** to enable accounts in development. If you previously set it in `apps/web/.env.local`, move it here to keep production builds and browser tests independent.

```dotenv
ACCOUNT_API_ORIGIN=https://localhost:3444
```

### 3. Apply the committed Prisma migrations

Stop the dev server. Use a fresh PowerShell window at the repository root with no exported `DATABASE_URL`. Confirm the local host and database name in `apps/api/.env` before migrating. The Prisma CLI reads the process environment, so load just the database URL for the API commands.

```powershell
$env:DATABASE_URL = node --env-file=apps/api/.env -p "process.env.DATABASE_URL || ''"
try {
  if (!$env:DATABASE_URL) { throw "Missing DATABASE_URL in apps/api/.env" }
  npm run db:generate -w @clickcue/api
  if ($LASTEXITCODE) { throw "Prisma client generation failed" }
  npm run db:migrate -w @clickcue/api
  if ($LASTEXITCODE) { throw "Migration failed" }
  npm run db:check -w @clickcue/api
  if ($LASTEXITCODE) { throw "Schema check failed" }
} finally {
  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
}
```

After all three checks pass, start `npm run dev` from the root. `db:migrate` runs `prisma migrate deploy` and `db:check` checks for schema drift. Repeat these steps after pulling new migrations. Routine startup generates the Prisma client and leaves the database schema alone. The committed migrations include the Better Auth tables.

### 4. Verify the setup

- [API health](https://localhost:3444/health) should return `{"ok":true,"service":"clickcue-api"}`.
- [Session lookup](https://localhost:3443/account/get-session) should return `null` when signed out. Open Studio, review consent, sign in with the test account and sign out.
- For a missing account button or a 404, check both account origins and the API credentials, then restart the command. For a proxy certificate error, verify `caddy trust` succeeded with the local server running and restart Node. If needed, set `$env:NODE_EXTRA_CA_CERTS = "$env:APPDATA\Caddy\pki\authorities\local\root.crt"` in PowerShell before starting dev with Caddy's default Windows storage.
