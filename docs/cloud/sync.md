# Optional project sync

Design decision for [#37](https://github.com/reskimulud/clickcue/issues/37), part of [phase 6](https://github.com/reskimulud/clickcue/issues/35). It builds on the [account design](accounts.md). Prices and provider limits were checked on 27 December 2026.

## Decision

**Approach.** Sync whole versions of a song. Every version names the version it was edited from, and the server makes it current only if that one still is. Any other version is a conflict that the musician settles. Nothing is merged or overwritten automatically.

**Local testing only.** The [Studio controls](../../apps/web/src/components/studio/account/SyncPanel.tsx) require the account proxy, the local sync switch and an allowed host: loopback, the protected staging origin, or the production origin from `NEXT_PUBLIC_SITE_URL`. Public activation waits for release testing.

The [prototype](../../apps/prototype/src/songSync.ts) remains the reference for the browser queue and conflict controls. The production web client and NestJS storage API are separate from it.

## Project API

For isolated tests, complete [account setup](../local-development.md), set `SYNC_ENABLED=true` only on the API, and restart. The disabled state and PR previews return 404 for the project routes. [Private staging](release.md#private-staging) also needs the web build switch. Other account endpoints still work. Leave the switch off in production until release testing is complete.

The [web client](../../apps/web/src/lib/cloudApi.ts) calls the [NestJS controller](../../apps/api/src/accounts/project.controller.ts) through the Studio origin. Every request needs the signed-in session and its user ID in `X-ClickCue-Account`. A different signed-in account returns `ACCOUNT_CHANGED` (409). POSTs require JSON and the matching origin. Use the paths below under `/account/projects`.

| Method and path | Behavior |
| --- | --- |
| POST / | Create or retrieve a project by `localId`. Each owner can have 50 projects. |
| GET / | List owned project metadata by last head change. Studio hides empty projects until the first save. |
| GET /:id | Read the head, schema and revision history including conflicts. |
| POST /:id/revisions | Send `id` (a new UUID), `parent` (empty for the first save), `schema` (1), `song`, `clips` and optional `resolved`. |
| GET /:id/revisions/:revision | Recover a stored song with its clip hashes and creation time. |
| POST /:id/clips | Send one MP3 in `base64`. The API computes the SHA-256 hash and stores one binary copy per project. |
| GET /:id/clips/:hash | Retrieve that project's MP3 as base64. |
| POST /:id/delete | Send an empty object to delete the project, versions and clips together. |

The [revision transaction](../../apps/api/src/accounts/revision.service.ts) locks the account row and then the owned project row before checking the current schema, prior attempts, referenced clips and parent. An exact retry returns the current head or repeats the conflict. Reusing a UUID with different content returns `VERSION_ID_REUSED`. On a stale parent the server commits the alternate version before returning `VERSION_CONFLICT` (409) and the current head. It marks both sides for at least 30 days of retention.

Upload hashes named in `MISSING_CLIPS` (422) and retry the same attempt. Unsupported schemas return `OUTDATED` (409). The server counts the UTF-8 JSON bytes of the allowed arrangement including its clip map (1 MiB), decoded bytes per MP3 (1 MiB) and distinct clips per version (20 MiB). The two POST routes allow 2 MiB of transport data for base64 and JSON framing. MP3 validation checks complete frame boundaries and headers without decoding audio.

The [song migration](../../apps/api/prisma/migrations/20261230000000_song_versions/migration.sql) adds empty heads to existing projects and creates revision and clip tables. The [storage migration](../../apps/api/prisma/migrations/20261231000000_sync_storage/migration.sql) adds a snapshot deadline and computes the size of existing and new revisions in PostgreSQL. Plan for a table rewrite and take a backup before deploying. Follow [database deployment](accounts.md#database-deployment). To roll back, stop sync writes and scheduled pruning, revert the API and preserve the additive tables and columns. Disabling the project routes alone leaves scheduled cleanup running. No local storage or archive migration is needed.

## Rules

1. Sync is off until the musician turns it on for a song. Signing in resumes only previously enabled songs for that account.
2. A connection is never needed to open, edit, play or save the song on the device.
3. A newer version waits until the musician loads it, so a song never changes during rehearsal.
4. Neither side of a conflict is lost. The version that was not chosen can be recovered for at least 30 days.
5. Turning sync off, signing out or deleting the cloud copy leaves the local song alone.
6. The `.mcue` file remains the portable backup and does not change.

## Data flow

```mermaid
flowchart LR
  subgraph Device["Each browser profile"]
    Studio["Studio"]
    Local[("clickcue<br/>open song · cue audio · file handles")]
    Engine["Sync engine"]
    Queue[("clickcue-sync<br/>latest version · its origin · unsent attempt")]
    Studio <--> Local
    Studio -- "autosave" --> Engine
    Engine -- "version to load" --> Studio
    Engine <--> Queue
  end
  subgraph APIService["NestJS API via the web origin"]
    API["/account/projects"]
  end
  DB[("PostgreSQL<br/>project · version · cue audio")]
  Engine -- "listed fields only" --> API
  API --> DB
```

Sync data has its own IndexedDB database. A new store in `clickcue` would raise that database's version. After a rollback, or in a tab with an older cached Studio, it would then fail to open and the song would seem to be gone.

## What is sent

| Sent | Stays on the device |
| --- | --- |
| Title, sections, click and cue levels | Reference recordings and waveforms |
| Text, position, voice, level and pan of each cue | Language and other preferences |
| MP3 audio of cues in the song | File handles and folders |
| Name, size, fingerprint, level and offset of each reference | Mute, solo, selection, zoom and undo history |

[`toCloudSong`](../../apps/api/src/contracts/song.ts) builds this list field by field. The browser uses it before sending and the server uses it again before storing. Only MP3 clips of up to 1 MB are accepted, so a WAV recording is refused even if a bug sends one.

A reference file name can reveal an unreleased title, and a fingerprint can identify a known recording. The consent text must mention both. The other device reconnects a recording by its fingerprint, the same way an opened `.mcue` file does.

## Versions

```mermaid
sequenceDiagram
  participant L as Laptop
  participant S as Server
  participant T as Tablet
  Note over L,T: Both have version A and go offline
  L->>S: B, edited from A
  S-->>L: B is current
  T->>S: C, edited from A
  Note over S: Keeps C as a conflict
  S-->>T: Conflict with B
  Note over T: Musician chooses
  T->>S: D, edited from B
  S-->>T: D is current, B and C stay recoverable
```

- **Repeated requests.** The browser creates the version ID and stores the attempt before sending it. Sending it again after a lost response adds nothing.
- **Two tabs.** Each tab remembers the version its own song came from. If the open song does not match the sync record, its origin counts as unknown and the server reports a conflict.
- **Edits during a download.** An edit counts from the moment Studio reports it. If one arrives before a newer version is complete, that version is not loaded and the edit is sent first. The conflict choice also stores such an edit before it loads the other version.
- **Account changes.** Every request names its account. The server refuses it when another account is signed in, and unsent edits wait until their own account returns.
- **Same song twice.** One account has one cloud copy per local song ID. Turning on sync for the same `.mcue` file on two devices connects them.
- **Older apps.** Studio drops song fields it does not know. Each version therefore carries `SONG_SCHEMA`, and an app with a lower number can neither load nor replace a newer song.
- **Timing.** Changes go out 10 seconds after the last edit and when Studio is hidden. New versions are looked up when Studio opens, returns to the front or comes back online. Failed attempts wait from 5 seconds up to 5 minutes.

Moving the current version and storing its content happen in one transaction. The library leaves transactions off for a database passed as `{ dialect, type }`, and a failed save then pointed to a version that did not exist. Accounts refuse to start in that case.

## States and draft copy

| State | English | Indonesian |
| --- | --- | --- |
| Off | Only on this device | Hanya di perangkat ini |
| `synced` | Synced | Tersinkron |
| `waiting` | Saved on this device. Syncs when you're back online. | Tersimpan di perangkat ini. Akan disinkronkan saat kamu online lagi. |
| `update` | A newer version is available. Load it? | Ada versi yang lebih baru. Muat sekarang? |
| `conflict` | This song was also changed on another device. | Lagu ini juga diubah di perangkat lain. |
| `signed-out` | Sign in again to sync this song. | Masuk lagi untuk menyinkronkan lagu ini. |
| `outdated` | Reload ClickCue to sync this song. | Muat ulang ClickCue untuk menyinkronkan lagu ini. |
| `removed` | The cloud copy was deleted. This song stays here. | Salinan cloud sudah dihapus. Lagu ini tetap di sini. |
| `rejected` | This song can't be synced. Save it as .mcue instead. | Lagu ini tidak bisa disinkronkan. Simpan sebagai .mcue saja. |

| Choice | English | Indonesian |
| --- | --- | --- |
| Turn on | Sync this song? Its arrangement, cue audio and reference file details are stored in your account. Recordings stay on this device. | Sinkronkan lagu ini? Aransemen, audio cue, dan detail file referensinya disimpan di akunmu. Rekaman tetap di perangkat ini. |
| Conflict, `mine` | Keep this version | Pakai versi ini |
| Conflict, `theirs` | Use the other version | Pakai versi satunya |
| Conflict, `both` | Keep both | Simpan keduanya |
| Turn off | Stop syncing on this device. The cloud copy stays. | Berhenti menyinkronkan di perangkat ini. Salinan cloud tetap ada. |
| Delete | Delete the cloud copy and its history? The song stays on your devices. | Hapus salinan cloud beserta riwayatnya? Lagu tetap ada di perangkatmu. |

Announce state changes to screen readers without moving focus. Never open the conflict choice over Live Mode or during playback.

## Deletion and retention

| Action | Local song | Cloud copy |
| --- | --- | --- |
| Turn off sync | Stays | Stays |
| Sign out | Stays, with unsent edits kept for that account | Stays |
| Delete the cloud copy | Stays on every device, which stop syncing it | Song, versions, cue audio and [share links](sharing.md) are deleted at once |
| Delete the account | Stays | Everything is deleted at once |

On each new save and during [daily cleanup](accounts.md#account-endpoints-and-cleanup), the [storage service](../../apps/api/src/accounts/storage.service.ts) keeps the newest 50 versions per song and always protects the current head. Both sides of a conflict stay for at least 30 days. A separate `sharedUntil` protects a [shared version](sharing.md#links-and-versions) even after the conflict deadline. The [link service](../../apps/api/src/accounts/share.service.ts) and daily cleanup lock the project and set this field to the latest active expiry, or null after the final link ends.

The daily job locks up to 25 projects at a time and skips busy projects until the next run. While holding those locks it prunes history, then removes only MP3s absent from every remaining version of that project and uploaded at least 24 hours ago. Uploading the same hash again restarts the grace period. If cleanup finishes first, a save missing its audio returns `MISSING_CLIPS` without changing the song. Repeat the upload and retry. A failed sweep can be rerun safely.

Backups follow the [account rules](accounts.md#data-map). After a restore, devices can hold versions the server no longer knows. A device with unsent edits then reports a conflict. A device without them is offered the restored version as an update, although it is older. The update prompt must therefore show when that version was saved.

Anyone who uses the same browser profile can still read a synced song after sign-out. See [shared devices](accounts.md#shared-devices).

## Limits and cost

An account can sync up to 50 songs within **32 MiB (33,554,432 bytes)** of payload. On a 1 GB database, 20 full accounts would use about 671 MB, leaving about 329 MB for indexes, row overhead, accounts and other data. Monitor actual database usage before increasing capacity. This budget allows one maximum-size song with room for history. The request bodies fit Vercel's [4.5 MB limit](https://vercel.com/docs/functions/limitations).

- Count the UTF-8 bytes of PostgreSQL's JSONB text for all retained arrangements and clip maps, including conflicts and shared snapshots. Count each distinct decoded MP3 once per project, including pending uploads. A snapshot points to an existing version and adds no second copy.
- A write above the cap rolls back with HTTP 403 and `STORAGE_QUOTA_EXCEEDED`. The response includes `limitBytes` and the shortfall in `overByBytes`. Back up a song locally and delete an unwanted cloud copy to free space immediately, or wait for abandoned uploads to expire and run cleanup. Existing saves remain readable. Exact retries add no bytes.
- Project requests share a limit of 60 per owner per minute across all devices and API instances, alongside the [address limit](accounts.md#account-endpoints-and-cleanup). On HTTP 429, respect `Retry-After`.

| Song with 50 versions | One version | Stored in PostgreSQL |
| --- | --- | --- |
| 10 sections, 30 cues | 14 KB | 0.9 MB |
| 40 sections, 200 cues | 90 KB | 5 MB |

These sizes were measured with 8 KB of audio per cue, like the demo. [Neon's free plan](https://neon.com/pricing) has 1 GB, which holds about 1,100 typical or 200 large songs. Its 100 CU-hours last about 400 active hours at the smallest size. The database [sleeps after 5 idle minutes](https://neon.com/docs/introduction/scale-to-zero), so that covers about 4,800 separate visits a month. This is why no browser polls it. The [$5 review limit](accounts.md#options-compared) covers accounts and sync together.

## Options compared

| Option | Assessment |
| --- | --- |
| **Whole versions with conflict choice** | Chosen. Songs are small, every state can be restored and the rules are easy to explain. |
| Last write wins | Simplest, but silently loses an arrangement. |
| Automatic field merge | Two valid edits can make a wrong song, for example a removed section and a cue moved into it. |
| CRDT or live co-editing | Needs a new song model and a permanent connection. Deferred in [#39](https://github.com/reskimulud/clickcue/issues/39). |
| Object storage for cue audio | A second service and access rule for a few hundred kilobytes per song. Reconsider if audio outgrows the database. |
| Browser background sync | Not available in every supported browser. The song is already safe on the device. |

## Turning on sync later

Follow [local setup](../local-development.md#optional-song-sync). The launcher derives the web switch from the API configuration. The separate [browser test build](../testing.md#studio-accounts) sets `STUDIO_SYNC=true` with a mock API origin.

[StudioSync](../../apps/web/src/lib/studioSync.ts) journals the latest autosave per account and project in `clickcue-sync`. An offline restart can use the last linked account ID to queue edits. It must confirm the active session before sending them. Sign-out clears this pointer and stops requests. Confirmed account deletion also removes that account’s records. Neither operation deletes the open project or cue cache in `clickcue` version 1.

[SongSync](../../apps/web/src/lib/songSync.ts) persists an attempt before sending it. Only missing cue clips are uploaded. If one has also disappeared from the local cache, the next attempt keeps its cue without the missing audio. A remote change never replaces the open song. Library reports newer versions, conflicts, storage limits and failures. It offers retry, local disconnection and separately confirmed deletion of the cloud copy.

[CloudPanel](../../apps/web/src/components/studio/account/CloudPanel.tsx) shows the open Studio song above the cloud collection. The stopped editor loads one ordered list when Library opens. A matching title alone never marks a song as current. [SyncPanel](../../apps/web/src/components/studio/account/SyncPanel.tsx) keeps setup and management with the open song, including while rehearsing.

[CloudRecovery](../../apps/web/src/components/studio/account/CloudRecovery.tsx) shows the saved time and offers a local `.mcue` backup before replacement. The same [detail view](../../apps/web/src/components/studio/account/LibraryDetail.tsx) opens on the right on desktop. On phones, sync management opens from the bottom and version review fills the screen. Back or Escape returns one step without applying a choice.

[CloudLibrary](../../apps/web/src/lib/cloudLibrary.ts) checks the head before and after fetching a song, verifies cue audio by hash and rejects stale selections. It journals late edits before accepting the other version. **Keep both** links the original to the cloud version and queues the local edits under a new song ID in the same transaction. **Restore as copy** opens a new local song without changing the cloud head.

Before public activation, verify quota handling, cleanup and rollback on the deployed service and repeat offline and playback checks on real devices.

## Rollback

Turn off the server setting. Devices treat a missing service as `waiting`, keep their songs and try again later. An older Studio ignores `clickcue-sync` and opens the same local song. Before deleting cloud data, announce it and offer `.mcue` downloads.

## Evidence

[Server tests](../../apps/prototype/tests/projects.test.ts) cover ownership, simultaneous versions, a failed save, outdated apps, limits, retention and deletion. [Device tests](../../apps/prototype/tests/sync.test.ts) cover the three conflict choices, lost responses, edits during a download, outages, account changes, two tabs and turning sync off. [Browser tests](../../apps/prototype/e2e/sync.spec.ts) edit one song offline in two copies of the production Studio, recover both versions, reconnect a renamed recording and compare every sent field with the list above. See [how to run them](../testing.md#cloud-prototype). Simultaneous saves, history limits and deletion also passed on PostgreSQL through PGlite in a throwaway script.

[Production tests](../../apps/api/tests/revisions.integration.ts) exercise independent PostgreSQL pools, replay, failure after a head update, recovery, ownership, deletion and clip limits. [Storage tests](../../apps/api/tests/storage.integration.ts) cover quota races between songs, per-owner throttling across addresses and cleanup during an uncommitted save. [Client tests](../../apps/web/tests/cloudApi.test.ts) capture synthetic requests and check the permitted fields and MP3 downloads. [Recovery tests](../../apps/web/tests/cloudRecovery.test.ts) delay downloads and writes. [Studio browser tests](../../apps/web/e2e/cloud-recovery.spec.ts) exercise recovery across two browser profiles and two tabs.

**Remaining release checks.** Physical phones and tablets, Safari and Firefox, and a hosted database. The browser tests call the engine from a script, because Studio has no controls for it yet.
