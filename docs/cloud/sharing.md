# Shared song links

Design decision for [#38](https://github.com/reskimulud/clickcue/issues/38), part of [phase 6](https://github.com/reskimulud/clickcue/issues/35). It builds on the [account](accounts.md) and [sync](sync.md) designs. Prices were checked on 27 December 2026.

## Decision

**Approach.** The owner of a synced song creates a secret link to one stored version. Anyone with the link can read that version without an account and save a copy of their own. A link ends on its date or when the owner revokes it.

**Local testing only.** The NestJS endpoints and the [Studio dialog](../../apps/web/src/components/sharing/ShareDialog.tsx) are off by default. The [recipient page](../../apps/web/src/app/shared/page.tsx) is static, sets `noindex` and `no-referrer` and stays outside the offline Studio fallback. Public activation waits for release checks.

Studio flushes pending edits and checks the saved revision against the local song before offering a link. The dialog and recipient page render the same [summary](../../apps/web/src/components/sharing/SongSummary.tsx). Reading a link never replaces a song or stores its clips. To [make a copy](../../apps/web/src/lib/sharing.ts), verify the cue MP3s and recheck access after all downloads. A download works even if local storage is unavailable. Opening in Studio requires a successful local check and compares the current autosave again inside the transaction that writes the new song and its clips.

The [prototype](../../apps/prototype/src/sharing.ts) contains the server rules, the [owner's dialog](../../apps/prototype/src/share/ShareDialog.tsx) and the [shared page](../../apps/prototype/src/share/SharedSong.tsx). It is never deployed.

## Rules

1. Nothing is shared until the owner has seen the preview and created a link.
2. A link always shows the same version. Later edits need a new link.
3. The shared page is read-only. Opening it changes nothing on the device.
4. A copy is a new song. Edits to it never reach the original, and later edits to the original never reach the copy.
5. Reference recordings are never included.
6. Ending a link stops it from opening. It cannot take back a saved copy.
7. The `.mcue` file still works without an account or a link.

## Data flow

```mermaid
flowchart LR
  subgraph Owner["Owner's browser"]
    Dialog["Preview and share dialog"]
  end
  subgraph APIService["NestJS API via the web origin"]
    Shares["/account/projects/:id/shares"]
    Read["/account/shared"]
  end
  DB[("PostgreSQL<br/>version · cue audio · link fingerprint")]
  subgraph Recipient["Recipient's browser"]
    Page["/shared#code<br/>read-only page"]
    Local[("clickcue<br/>open song · cue audio")]
    File[".mcue file"]
  end
  Dialog -- "session of the owner" --> Shares
  Shares --> DB
  Dialog -. "link, sent by the owner" .-> Page
  Page -- "code in a header" --> Read
  Read --> DB
  Page -- "open a copy" --> Local
  Page -- "save" --> File
```

## What a link shows

| Shown | Never shown |
| --- | --- |
| Title, sections, tempo and meter | Reference recordings and waveforms |
| Text, position and MP3 audio of each cue | File handles and folders |
| Voice, volume and timing settings | The owner's email, account or sign-in |
| Name, size and fingerprint of each reference file | Project ID, other versions and other links |

These are the fields that [sync stores](sync.md#what-is-sent). Sharing adds none. The dialog shows the preview from the stored version, with the same component as the shared page.

A reference file name can reveal an unreleased title. The preview lists every name before the link exists.

## Access

| | Owner | Anyone with the link | Anyone else |
| --- | --- | --- | --- |
| Create, list and revoke links | Yes | No | No |
| Read the shared version and its cue audio | Yes | Until the link ends | No |
| Read other versions | Yes | No | No |
| Change the original | Yes | No | No |

- **The link is the key.** Recipients can forward it, and it stays in their chat and browser history. Signing in adds and removes nothing.
- **The code is hard to guess and is not stored.** It has 32 random characters. The database keeps only its SHA-256 fingerprint, so a leaked table opens nothing and nobody can show the link again.
- **The code stays out of logs.** It follows `#`, which browsers do not send. The page passes it in the `X-ClickCue-Share` header, and answers are not cached.
- **Ended links reveal nothing.** Wrong, expired and revoked links get the same answer.

## Links and versions

- A link works for 7, 30 or 90 days. The default is 30. A song can have 20 active links.
- Open edits are sent before the preview, so the owner shares what is on the screen. A conflict must be settled first.
- A shared version and its audio stay stored until the link ends, also beyond the [50 newest versions](sync.md#deletion-and-retention).
- A copy gets a new song ID. The owner can open their own link without replacing the original in the cloud. A recipient who turns on sync gets a separate project.

## Ending a link

| Event | Link | Saved copies |
| --- | --- | --- |
| Revoke | Stops at once | Stay |
| Its date passes | Stops at that moment | Stay |
| Delete the cloud copy or the account | Stops at once | Stay |
| Turn off sync or sign out | **Keeps working** | Stay |
| Edit the song | Still shows the shared version | Stay unchanged |

If a link ends while a copy is downloading, the copy is not saved and the recipient's open song stays as it was. The dialog says that saved copies stay, both before a link is created and after one is revoked. It also says that links outlive sign-out.

A backup restore can bring back a revoked link. Replay revocations together with the [deletions](accounts.md#data-map).

## Reference files and recovery

| Situation | What to do |
| --- | --- |
| Copy opened without recordings | Click and cues play at once. Connect your own copy of each listed file. Studio recognizes it by its fingerprint, also under another name. |
| Link lost by the owner | Revoke it and create a new one. |
| Link ended | Ask the sender for a new one. A saved copy or `.mcue` file still opens. |
| Copy opened in the wrong browser | Save the `.mcue` file and open it in the other one. On an iPhone, Safari and the installed app [do not share storage](https://bugs.webkit.org/show_bug.cgi?id=181849). |
| Owner can no longer sign in | Links cannot be revoked and end within 90 days. |

Studio holds one song per browser. The shared page names the song that a copy would replace and offers to save it as `.mcue` first. Until it has read that song, only the `.mcue` file of the copy is available. If reading fails, the page says so and offers to try again.

## Link or team workspace

| | Shared link | Team workspace, deferred in [#39](https://github.com/reskimulud/clickcue/issues/39) |
| --- | --- | --- |
| Shows | One fixed version | The current song |
| For | Anyone with the link | Named members with accounts |
| Editing | Each person edits their own copy | Members edit the same song |
| Later changes | Never arrive | Reach every member |

## Limits and cost

| Song | Read the page | Save a copy | Requests for a copy |
| --- | --- | --- | --- |
| 10 sections, 30 cues | 10 KB | 0.3 MB more | 30 |
| 40 sections, 200 cues | 63 KB | 2.1 MB more | 200 |

These sizes were measured without compression and with 8 KB of audio per cue. The 5 GB of monthly traffic in [Neon's free plan](https://neon.com/pricing) covers about 15,000 typical or 2,250 large copies. A copy skips audio that the browser already has.

Links add no service. The [$5 review limit](accounts.md#options-compared) covers accounts, sync and sharing together. Unlike sync, a link can be opened by people without an account, so activation needs a request limit.

## Options compared

| Option | Assessment |
| --- | --- |
| **Secret link to one version** | Chosen. A band member needs no account, and the owner knows exactly what was shared. |
| `.mcue` file | Works today and stays. It cannot expire or be revoked. |
| Link for one email address | Recipients need an account and we need an email service. They can still pass on a copy. Deferred with teams in [#39](https://github.com/reskimulud/clickcue/issues/39). |
| Link that follows the song | Shares unfinished edits and can change a song before a show. This is what a workspace is for. |
| Password on the link | A second secret that usually travels through the same chat. |

## Snapshot API

Follow [local setup](../local-development.md#optional-snapshot-links). Set `SHARING_ENABLED=true` only on the API. Previews and disabled builds return 404. [Owner routes](../../apps/api/src/accounts/share.controller.ts) require the session cookie and matching `X-ClickCue-Account`. Use same-origin JSON for POST requests.

| Route | Result |
| --- | --- |
| `POST /account/projects/:id/shares` | With sync enabled, send `revision` and optionally `days` (7, 30 or 90, default 30). Returns `id`, `createdAt`, `expiresAt` and the only copy of `code`. |
| `GET /account/projects/:id/shares` | Lists active link IDs and dates only. |
| `POST /account/projects/:id/shares/:share/delete` | Send `{}` to revoke the link by ID. Repeating the request is safe. |
| `GET /account/shared` | Returns `schema`, `expiresAt` and the stored song and clip map in `content`. |
| `GET /account/shared/clips/:hash` | Returns `base64` only for a cue MP3 referenced by that exact version. |

The last two routes use only `X-ClickCue-Share` for access. Each checks expiry and responds with `private, no-store` and `no-referrer`. Unknown, malformed, revoked, deleted and expired codes all return 404 with `SHARE_NOT_FOUND`. Omit credentials on these reads. Keep the 32-character code in the URL fragment on the recipient page. Exclude fragments, the share header and creation responses from logs, telemetry and analytics.

[Rate limits](../../apps/api/src/accounts/maintenance.service.ts) allow 300 public requests per address and 600 per link each minute across API instances. These budgets accommodate a song with 200 cue clips. Reads and clips use the same counters. Excess requests return 429 and `Retry-After: 60`. Use the [trusted ingress and daily cleanup](accounts.md#account-endpoints-and-cleanup) required for accounts.

The [link migration](../../apps/api/prisma/migrations/20270101000000_snapshot_links/migration.sql) adds a table keyed by the SHA-256 fingerprint of 24 random bytes encoded as base64url. Each row references one revision within its project. [ShareService](../../apps/api/src/accounts/share.service.ts) locks the owner and project before checking the 20-link limit and changing retention. The newest active expiry protects that revision and its clips. They count once against the [account quota](sync.md#limits-and-cost). Daily cleanup removes expired links and recomputes protection before pruning versions and clips, even with sharing disabled.

## Turning on sharing later

1. Complete the [sync steps](sync.md#turning-on-sync-later) and [database deployment](accounts.md#database-deployment).
2. Review the local and [staging](release.md#private-staging) origin checks and build switches. Confirm the privacy notice and reporting contact.
3. Test the owner and recipient flows in both languages on physical devices, including recovery when another tab has the original open.
4. Verify access limits, log redaction, cleanup, revocation and rollback on the deployed service before enabling public use.

## Rollback

Turn off `SHARING_ENABLED` to suspend access. Saved copies, `.mcue` files, local songs and sync keep working. Re-enabling sharing restores access to unexpired links that were never revoked. Disabling sync alone stops new links. It leaves reads, listing and revocation available. Keep the additive table and existing deadlines through an API rollback. Replay revocations after restoring a backup.

## Evidence

[API tests](../../apps/api/tests/shares.test.ts) cover feature switches, owner validation, privacy headers, response filtering and both rate limits. [PostgreSQL tests](../../apps/api/tests/shares.integration.ts) use two NestJS instances with mocked Google sign-in to exercise the last available slot, per-link and address throttling, fixed contents, expiry, cleanup, sign-out and cascading deletion. See [database checks](../testing.md#account-database-checks).

[Studio browser tests](../../apps/web/e2e/sharing.spec.ts) cover the owner and recipient flows in English and Indonesian, including conflict handling, revocation, storage failures and another tab saving changes. [Request tests](../../apps/web/tests/cloudApi.test.ts) check anonymous reads and the final access check.

### Prototype evidence

[Server tests](../../apps/prototype/tests/shares.test.ts) cover each row of the access table, expiry, revocation, deletion, limits and retention. [Engine tests](../../apps/prototype/tests/sharing.test.ts) cover the preview, copies by the owner and by another account, links that end during a download, outages and outdated apps. [Browser tests](../../apps/prototype/e2e/sharing.spec.ts) use the production Studio. They compare the preview with the shared page, then open a copy without an account, reconnect a recording, play and edit offline and check that the original did not change. They also open revoked, expired and wrong links, hold back and break the storage of the receiving device, save both `.mcue` files and use the dialog and page by keyboard, at phone width, in both languages and with an accessibility scan. See [how to run them](../testing.md#cloud-prototype). Retention, expiry, revocation and deletion also passed on PostgreSQL through PGlite in a throwaway script.

**Prototype limitations.** Physical phones, Safari and Firefox, screen readers, a hosted database, request limits and two devices that create links at the same moment, which can exceed the limit of 20. The dialog is opened by a script, because Studio has no button for it yet.
