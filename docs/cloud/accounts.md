# Optional accounts and data ownership

Design decision for [#36](https://github.com/reskimulud/clickcue/issues/36), part of [phase 6](https://github.com/reskimulud/clickcue/issues/35). Prices and provider limits were checked on 27 December 2026.

## Decision

**Approach.** Use [Better Auth](https://better-auth.com) with PostgreSQL and Google sign-in, served from the web origin under `/account`.

**Production activation is deferred.** Keep the optional Studio controls off until [project sync](sync.md) ships. An account without sync gives a musician nothing and leaves us holding personal data.

The [prototype](../../apps/prototype/src/accounts.ts) runs the real library with an in-memory database and a stand-in for Google. It is never deployed. The production account code runs in NestJS with browser controls in the web app.

## Rules

1. Studio, Live Mode, voice requests and `.mcue` files work without an account.
2. The local project belongs to the device. Signing in, switching accounts, signing out and deleting an account never read, change, upload or remove it.
3. A project reaches the server only through an explicit action on that project.
4. The server takes the owner from the session and creates the project ID. A `.mcue` file keeps its ID when shared, so two people can hold the same local ID.
5. Studio never waits for the account service. An error means "unknown", not "signed out".

## Data flow

```mermaid
flowchart LR
  subgraph Device["Browser profile"]
    Local[("IndexedDB and localStorage<br/>project · cue audio · file handles")]
    Studio["Studio"]
    Cookie["HttpOnly session cookie"]
    Studio <--> Local
  end
  subgraph Web["Web origin"]
    Pages["Static Studio pages"]
    Proxy["/account"]
  end
  Proxy --> Account["NestJS API · Better Auth and Prisma"]
  Google["Google sign-in"]
  DB[("PostgreSQL<br/>user · account · session · project owner")]
  Pages --> Studio
  Studio -- "only after a user action" --> Proxy
  Cookie --> Proxy
  Account <-- "subject and email" --> Google
  Account <--> DB
```

The web app and voice API use separate `vercel.app` subdomains. `vercel.app` is on the [Public Suffix List](https://publicsuffix.org/list/public_suffix_list.dat), so browsers treat them as different sites and can block a cookie set by the API. Serving `/account` from the web origin avoids this without buying a domain. The [Next.js rewrite](../../apps/web/next.config.ts) forwards account requests and cookies to NestJS. Only `apps/api` holds credentials and accesses PostgreSQL.

`/studio` is prerendered and stored in the offline cache. Never render identity into it on the server. Fetch the session from the page instead.

## Sessions

| Situation | Behavior |
| --- | --- |
| Sign in | Google returns to `/studio`. A new random token is stored in a signed `Secure`, `HttpOnly`, `SameSite=Lax` cookie for that host. |
| Normal use | Every account request checks the session in the database. The cookie cache stays off so that revocation is immediate. |
| Expiry | Sessions end 30 days after sign-in, even in use. The user signs in again. Local work continues. |
| Sign out | The server deletes the session. A copied cookie stops working. |
| Lost device | "Sign out other devices" revokes every other session. |
| Account change | Sign out, then sign in with another account. Each account sees only its own cloud projects. |
| Offline | Studio opens from the offline cache. Account actions wait for a connection. |
| Account service or database down | Requests return an error and keep the cookie. Editing, playback, autosave and `.mcue` keep working. |
| Google down | Existing sessions continue. New sign-ins fail with a retry message. |
| Delete account | Needs a sign-in within the last 10 minutes. Removes the user, sessions and project ownership at once. |

Better Auth keeps the session token readable in the database. The cookie also needs a signature made with `AUTH_SECRET`, so a leaked table alone cannot be used to sign in.

Sign-in leaves the page. Studio normally saves 400 ms after the last change. After consent, [the save hook](../../apps/web/src/components/studio/hooks/useProjectSave.ts) cancels that timer, waits for older writes and commits the current project and rendered cue audio together. If a write fails or the song changes while waiting for Google, Studio stays open and offers a `.mcue` backup. Switching accounts also requires consent and a successful save before signing out the previous account.

[Account in Studio](../../apps/web/src/components/studio/account/AccountControls.tsx) offers the privacy notice in both languages. It requests a session asynchronously on startup, when opening account or song actions and on return to the tab or network. The API returns `null` for both absent and expired sessions. A per-tab flag in session storage remembers a previous session without storing a user ID or email. An explicit sign-out or deletion clears it. With session storage blocked, that distinction lasts until reload. A service error shows retry and leaves the cookie alone.

Choose **Sign in** to review consent or **Back to Studio** to keep working locally. Once signed in, open the avatar for **Library** when sync is available, **Assistants** when enabled, **Settings** and **Sign out**. Settings contains account switching, session revocation, privacy and deletion. The same destinations appear in the sidebar or along the bottom on small screens. The avatar keeps sign-out available on phones.

The [full-screen view](../../apps/web/src/components/studio/account/AccountPage.tsx) uses a native modal dialog over the current Studio instance. The browser keeps focus inside it. **Back to Studio** returns to the current mode and song. Only a confirmed cloud operation can replace the song. Use **Song actions** in the stopped editor to share a synced song or review assistant drafts.

## Shared devices

Anyone using the same browser profile can open the local project, cached cue audio and remembered file handles, whoever is signed in. This is how Studio works today. The interface must say so and suggest separate browser profiles.

[Project sync](sync.md) keeps its records per account and apart from the open song. Edits that were not sent before sign-out stay on the device until that account signs in again.

## Data map

| Data | Where | Purpose | Kept until |
| --- | --- | --- | --- |
| Songs, cue audio, file handles, language | Device only | Editing and playback | The user clears it |
| Reference recordings | Device only | Playback | Never uploaded |
| Google subject and email | Database | Recognize the account and show which one is active | Account deletion |
| Session token and dates | Database | Keep a browser signed in | Sign-out, expiry or deletion |
| Project ID, local ID and owner | Database | Authorize access | Project or account deletion |
| Synced songs and cue clips | Database | [Project sync](sync.md#what-is-sent), if turned on | [History and upload cleanup](sync.md#deletion-and-retention), project or account deletion |
| Assistant connection, allowed song IDs and permissions | PostgreSQL | [Optional MCP access](assistants.md#connection-api) | Disconnect, session deletion, account deletion or daily removal after expiry |
| Fingerprint and dates of a share link | Database | [Open and revoke links](sharing.md#access) | Revocation, expiry, project or account deletion |
| Assistant connection: app address, chosen songs and dates | Database | [Let an assistant read songs](assistants.md#permissions) | Disconnecting, 8 hours, sign-out or account deletion |
| Speech generated for a draft | Database and Google Text-to-Speech | [Place cues precisely](assistants.md#cue-length-and-position) | 7 days, project or account deletion |
| Draft from an assistant | Database | [Review before accepting](assistants.md#drafts) | The answer, 7 days, project or account deletion |
| Fingerprint of an answered draft | Database | [Keep it from coming back](assistants.md#drafts) | 7 days, project or account deletion |
| Per-minute keyed digest of the client address, sync owner or share fingerprint and a counter | PostgreSQL | Shared account request limits | Next daily cleanup after expiry |
| Voice status and character counts | API logs | Limits and abuse | Review host retention and ingress redaction before release |
| Email, Google account mapping, projects, revisions and cue clips | Encrypted backup volume | [Recovery](release.md#restore-and-deletion-replay) | Maximum seven days including replicas and versions |
| Current account and project ID fingerprints | Restricted restore workspace | Replay deletions | Removed when the restore exits. Apply the same storage expiry to interrupted runs. |

Name, photo, Google tokens, IP address and user agent are discarded before storage. Sign-in asks Google only for `openid email`. Studio voice requests need no account. Assistant speech checks the grant and uses a keyed account digest for rate limits. Google receives no ClickCue identifiers.

Ask for consent before the redirect to Google. Explain what is stored and link to a privacy notice in both languages. Consent to an account does not cover uploading a project.

Deletion removes live records immediately. Backups expire within 7 days, and a restore must replay deletions made since the backup. Indonesia's [Law 27 of 2022](https://id.wikisource.org/wiki/Undang-Undang_Republik_Indonesia_Nomor_27_Tahun_2022) sets 3 × 24 hours to stop processing after consent is withdrawn (Article 40) and to report a breach (Article 46). Get the notice and these duties reviewed before activation. This is an engineering reading, not legal advice.

## Options compared

| Option | Cost | Assessment |
| --- | --- | --- |
| **Better Auth and PostgreSQL** | MIT library. [Neon](https://neon.com/pricing) is free up to 1 GB and 100 CU-hours per project, then $0.106 per CU-hour and $0.35 per GB-month. | Chosen. Revokes sessions immediately, runs on Vercel and Docker, and keeps identity data in our database. We own updates, backups and incident response. |
| Clerk | [Free](https://clerk.com/pricing) up to 50,000 monthly retained users. Pro is $25 a month. | Least maintenance. Production needs [a domain we own](https://clerk.com/docs/guides/development/deployment/production). The free plan fixes sessions at 7 days. No self-hosting. |
| Supabase Auth | [Free](https://supabase.com/pricing) up to 50,000 monthly active users. Pro starts at $25 a month. | Free projects pause after a week without activity. [Session limits](https://supabase.com/docs/guides/auth/sessions) need Pro. An issued access token stays valid until it expires. |
| No accounts | None | Remains the behavior until sync is approved. |

**Budget.** Start at $0 and stop for review above $5 a month. For scale, 15 CU-hours and 1 GB on Neon's paid plan cost about $1.94. Neon's free plan lists no scheduled snapshots, so it needs a separate `pg_dump` job. Self-hosted installs can enable accounts with their own PostgreSQL database and Google client. Without the settings below, accounts stay off.

## Recovery and secrets

- **Lost Google access.** Version one has no other way in, so cloud data cannot be recovered. Say this before sign-in and keep recommending `.mcue` backups. A second sign-in method is a later decision.
- **Settings.** `DATABASE_URL`, `AUTH_SECRET`, `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` stay on the server. Never use the `NEXT_PUBLIC_` prefix. Use separate values for local development, [private staging](release.md#private-staging) and production. Leave other previews empty.
- **Leaked `AUTH_SECRET`.** Replace it. Every session ends and users sign in again.
- **Leaked database URL.** Rotate it, revoke all sessions and follow the breach duties above.

## Database deployment

The [NestJS provider](../../apps/api/src/accounts/account-database.ts) prepares one lazy Prisma client per API instance, with a pool of up to five connections. The [schema](../../apps/api/prisma/schema.prisma) covers users, Google accounts, sessions, verification, project ownership, song revisions, cue clips and request counters. Better Auth 1.7.32 declares Prisma 5–7 support. Use matching Prisma CLI, client and PostgreSQL adapter versions (7.10.1), with transactions explicitly enabled. The root overrides pin patched versions of the CLI's Effect and MySQL dependencies. Recheck the audit and [integration tests](../testing.md#account-database-checks) before upgrading.

1. Use a dedicated PostgreSQL database per environment with the default public schema. Keep DDL privileges and the Prisma migration ledger with a migration role. Grant the runtime role schema usage and required operations on the nine application tables. Budget connections across API instances.
2. Confirm a restorable backup. The protected [staging and production workflows](release.md#production-deployment) automate dependency installation, migration and schema verification in GitHub Actions before Vercel deployment. Each uses a direct migration URL as `DATABASE_URL`. The Prisma config reads the release environment separately from the API's runtime `.env`. Google credentials are unnecessary for this step.
3. The workflows run `npm run db:migrate -w @clickcue/api` before deploying. Prisma Migrate serializes deploys and records versions in `_prisma_migrations`. The initial SQL runs in a transaction. Stop on failure and inspect the migration status. Never edit an applied migration. The next command, `npm run db:check -w @clickcue/api`, compares the resulting schema with Prisma and blocks deployment on mismatch.
4. Supply the runtime URL and auth settings to the API only. See the [README](../../README.md#optional-account-database). Leave them out of PR previews. A missing setting disables the runtime provider. Client generation needs no database and never runs migrations.
5. Rotate database or OAuth credentials by issuing replacements, updating the API environment, restarting instances and revoking old credentials. Rotating `AUTH_SECRET` requires a coordinated restart and fresh sign-in. Follow the incident guidance above for leaks.

**Rollback.** Stop writers and revert the API release. The previous voice-only API ignores the additive tables. Preserve data and use a forward migration for corrections. If a failed migration rolled back fully, verify the database before marking it rolled back with Prisma Migrate resolve. For an unused installation, restore the pre-deploy snapshot into a separate database and validate before switching. Never reset a populated production database.

## Account endpoints and cleanup

The [NestJS account module](../../apps/api/src/accounts/account.module.ts) serves [sign-in and sessions](../../apps/api/src/accounts/account.controller.ts) and [project ownership](../../apps/api/src/accounts/project.controller.ts) through the HTTPS Studio origin in production. [Local development](../local-development.md) also supports HTTP on localhost with Studio on port 3000 and the API on 3001. The web build forwards `/account/*` only with a trusted `ACCOUNT_API_ORIGIN`. The development Preview also needs its [server proxy](../../apps/web/src/proxy.ts) and protected branch settings. Set it only to a trusted API because it receives browser cookies. Keep the API behind an ingress that replaces untrusted forwarding headers with the client address. Exclude cookies, OAuth queries, authorization headers, `X-ClickCue-Share` and response bodies from access logs. Keep the routes out of CDN and service worker caches.

- Send JSON from `ACCOUNT_ORIGIN`. Start with `POST /account/sign-in/social` and `{"provider":"google","callbackURL":"/studio"}`. Navigate to the returned URL. Register `<web origin>/account/callback/google` with Google. For assistant sign-in, the API verifies the [signed request](assistants.md#connection-api) and constructs a return URL on `/assistant/connect`. The regular Studio endpoint still accepts only `/studio`. A failed callback returns to Studio with `account=cancelled` or `account=error`.
- `GET /account/get-session` returns `null` or a user with ID and email. On every project request and authenticated POST send that ID in `X-ClickCue-Account`. On HTTP 409 with `ACCOUNT_CHANGED`, refresh the active account before allowing another action.
- Send `{}` to `POST /account/sign-out`, `/account/revoke-other-sessions` or `/account/delete-user`. Deletion requires sign-in within ten minutes. The Better Auth transaction and database cascades remove the user's live records.
- `POST /account/projects` takes a local ID in `localId`. It returns the same project for repeated requests by one owner, with up to 50 projects per account. These routes, version history and cue clips require the [project API switch](sync.md#project-api). Signing in can resume uploads of songs already enabled for that account.
- All API instances share a PostgreSQL limit of 60 account requests per address per minute. Public [snapshot reads](sharing.md#snapshot-api) use separate address and link limits. Project requests also share 60 requests per owner per minute across addresses. The counter table stores separate keyed digests that change every minute, without raw addresses or user IDs. HTTP 429 includes a retry delay. Storage failures return an error so Studio can preserve the current session.

Set an independent `CRON_SECRET` of at least 32 random characters on the API. [Vercel Cron](../../apps/api/vercel.json) calls `GET /internal/account-cleanup` daily at 03:00 UTC with a bearer token. On Docker or another host, schedule the same HTTPS request daily on the API origin with `Authorization: Bearer <CRON_SECRET>` from a secret store. Check for HTTP 204 and alert on failure. The job removes expired sessions, verification records, [assistant grants](assistants.md#connection-api), waiting drafts, answered digests, OAuth tokens, client assertions and rate counters, then removes expired links and runs [history and clip cleanup](sync.md#deletion-and-retention) in separate transactions. Session checks enforce expiry even if the job is late.

Monitor the [daily jobs](release.md#scheduled-operations). An authorized cleanup in staging or production returns HTTP 503 when account storage is unconfigured. Other previews never reach the database. Include expired draft speech in retention checks.

Before activation, review the privacy notice and complete project sync. Verify Google, cookie forwarding and scheduled cleanup on the deployed service.

### Draft copy

| Purpose | English | Indonesian |
| --- | --- | --- |
| Sign in | Continue with Google | Lanjutkan dengan Google |
| Before sign-in | Your songs stay on this device. ClickCue stores your email address to recognize your account. | Lagumu tetap di perangkat ini. ClickCue menyimpan alamat emailmu untuk mengenali akunmu. |
| Shared device | Anyone using this browser can open the song on this device. | Siapa pun yang memakai browser ini bisa membuka lagu di perangkat ini. |
| Sign out | Sign out. The song on this device stays here. | Keluar. Lagu di perangkat ini tetap tersimpan. |
| Other devices | Sign out other devices | Keluar dari perangkat lain |
| Expired | Sign in again to use your account. You can keep working on this device. | Masuk lagi untuk memakai akunmu. Kamu tetap bisa bekerja di perangkat ini. |
| Unavailable | Your account can't be reached right now. You can keep working on this device. | Akunmu sedang tidak bisa dihubungi. Kamu tetap bisa bekerja di perangkat ini. |
| Delete | Delete your account? This removes your email address and cloud projects. The song on this device stays here. | Hapus akunmu? Alamat email dan proyek cloud akan dihapus. Lagu di perangkat ini tetap tersimpan. |

## Rollback

Use the [dependency order](release.md#rollback) to suspend cloud access. Remove the account origins and keep the database settings needed for maintenance. Permanent closure requires separate approval, notice, an export period and verified deletion of live data and backups.

## Evidence

[API tests](../../apps/api/tests/handlers.integration.ts) exercise the production handlers on PostgreSQL with mocked Google. [Prototype account tests](../../apps/prototype/tests/accounts.test.ts) cover the redirect, stored fields, revocation, expiry, account separation, cross-site requests, deletion and a failed database. [Browser tests](../../apps/prototype/e2e/accounts.spec.ts) load the production Studio beside the account service. They compare local data across two accounts and check offline playback, cached files and an unavailable service. See [how to run them](../testing.md#cloud-prototype).

The [Studio account checks](../testing.md#studio-accounts) cover a default build with no requests and an opt-in build with mocked accounts. They also test offline startup, local recovery and playback through an outage.
