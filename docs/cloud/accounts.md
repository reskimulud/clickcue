# Optional accounts and data ownership

Design decision for [#36](https://github.com/reskimulud/clickcue/issues/36), part of [phase 6](https://github.com/reskimulud/clickcue/issues/35). Prices and provider limits were checked on 27 December 2026.

## Decision

**Approach.** Use [Better Auth](https://better-auth.com) with PostgreSQL and Google sign-in, served from the web origin under `/account`.

**Activation is deferred.** No sign-in ships before [project sync](sync.md). An account without sync gives a musician nothing and leaves us holding personal data.

The [prototype](../../apps/prototype/src/accounts.ts) runs the real library with an in-memory database and a stand-in for Google. It is never deployed. Move the parts that ship into the web app and delete the rest when phase 6 ends.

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
    Account["/account"]
  end
  Google["Google sign-in"]
  DB[("PostgreSQL<br/>user · account · session · project owner")]
  Pages --> Studio
  Studio -- "only after a user action" --> Account
  Cookie --> Account
  Account <-- "subject and email" --> Google
  Account <--> DB
```

The web app and voice API use separate `vercel.app` subdomains. `vercel.app` is on the [Public Suffix List](https://publicsuffix.org/list/public_suffix_list.dat), so browsers treat them as different sites and can block a cookie set by the API. Serving `/account` from the web origin avoids this without buying a domain. `apps/api` stays limited to voice requests.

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

Sign-in leaves the page. Studio saves 400 ms after the last change, so the sign-in control must finish saving before it redirects. The prototype lost a new project without this.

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
| Synced songs | Database | [Project sync](sync.md#what-is-sent), if turned on | Project or account deletion |
| Fingerprint and dates of a share link | Database | [Open and revoke links](sharing.md#access) | Revocation, expiry, project or account deletion |
| Assistant connection: app address, chosen songs and dates | Database | [Let an assistant read songs](assistants.md#permissions) | Disconnecting, 8 hours, sign-out or account deletion |
| Speech generated for a draft | Database and Google Text-to-Speech | [Place cues precisely](assistants.md#cue-length-and-position) | 7 days, project or account deletion |
| Draft from an assistant | Database | [Review before accepting](assistants.md#drafts) | The answer, 7 days, project or account deletion |
| Fingerprint of an answered draft | Database | [Keep it from coming back](assistants.md#drafts) | 7 days, project or account deletion |
| IP address and cue length | Voice API logs, as today | Limits and abuse | Hosting log retention |

Name, photo, Google tokens, IP address and user agent are discarded before storage. Sign-in asks Google only for `openid email`. Accounts are never linked to voice requests.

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
- **Settings.** `DATABASE_URL`, `AUTH_SECRET`, `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` stay on the server. Never use the `NEXT_PUBLIC_` prefix. Use separate values for development and production, and none on preview deployments.
- **Leaked `AUTH_SECRET`.** Replace it. Every session ends and users sign in again.
- **Leaked database URL.** Rotate it, revoke all sessions and follow the breach duties above.

## Database deployment

The [web server module](../../apps/web/src/server/accounts.ts) prepares a lazy `pg` pool with up to five connections per process. No handler uses it yet. The [initial migration](../../apps/web/database/001-accounts.sql) matches Better Auth 1.7.32, including its verification table, and adds project ownership. The authentication library stays in the prototype until the route ships. Pass the pool directly to the adapter for transaction support.

1. Use a dedicated PostgreSQL database per environment. Set a consistent search path for the migration and runtime roles. Keep schema ownership and DDL with the migration role. Grant the runtime role schema usage and only the required table operations on the five application tables. Leave the migration ledger private. Budget connections across instances and use a managed pool endpoint for runtime when needed.
2. Back up the database. From the repository root on a trusted release runner install dependencies with `npm ci`. Inject only the migration role’s direct `DATABASE_URL` from the secret store. The CLI reads the process environment, not Next.js env files. It needs no Google or signing credentials.
3. Run `npm run db:migrate -w @clickcue/web` before deploying. Concurrent runs take turns on a transaction advisory lock. The schema and version ledger commit together. A failed step rolls back the batch. Check `clickcue_migrations` for version `001-accounts`. Never edit applied SQL. Append a numbered migration, its reverse and a registry entry.
4. Supply the runtime URL and the three auth settings only to the web server as described in the [README](../../README.md#optional-account-database). Preview deployments refuse the database even if configured. A missing setting disables the account pool. Existing Studio use stays local.
5. For credential rotation, issue replacement database or OAuth credentials, update the web environment, restart all instances and revoke the old credentials. Rotating `AUTH_SECRET` requires a coordinated restart and fresh sign-in. Follow the incident guidance above for leaks.

**Rollback.** Stop writers and roll back the application first. Preserve a populated database and apply a forward fix. For an unused installation, run `npm run db:rollback -w @clickcue/web` with the migration role. This undoes one version, leaving the ledger. Version 001 locks the tables and refuses to drop any containing data. Check the target database, ledger and server logs on failure. The CLI omits connection details.

## Turning on sign-in later

The same configuration ran in a throwaway copy of the web app as a Next.js route handler, where `/studio` stayed static. It also completed sign-in, project ownership and deletion on PostgreSQL through PGlite. Neither copy is committed. A hosted database, real Google credentials and a Vercel deployment remain untested.

1. Review `better-auth` for runtime use in `apps/web` and verify its required schema against the deployed version.
2. Move `accounts.ts` into the web app and add one route handler for `/account`.
3. Create the Google client with the callback `<web origin>/account/callback/google` and set the server settings.
4. Run database migrations as a deployment step instead of on startup.
5. Share rate limits across instances and delete expired sessions daily.
6. Add the Studio controls below, the privacy notice and a save before the redirect.
7. Port the prototype tests and repeat them against the deployed service.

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

Remove the settings to turn accounts off. Studio keeps working because no local feature depends on them. Announce the closure first, offer `.mcue` downloads for any cloud projects, then delete the database, its backups and the Google client.

## Evidence

[Account tests](../../apps/prototype/tests/accounts.test.ts) cover the redirect, stored fields, revocation, expiry, account separation, cross-site requests, deletion and a failed database. [Browser tests](../../apps/prototype/e2e/accounts.spec.ts) load the production Studio beside the account service. They compare local data across two accounts and check offline playback, cached files and an unavailable service. See [how to run them](../testing.md#cloud-prototype).

Studio makes no account requests yet. The browser tests prove that a session does not disturb it and will guard the real controls once they exist.
