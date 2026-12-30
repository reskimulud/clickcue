# Cloud release checklist

Track [#79](https://github.com/reskimulud/clickcue/issues/79) under [#64](https://github.com/reskimulud/clickcue/issues/64). Run these checks for each release candidate. **All optional services start at NO-GO.** Only a separately authorized decision can enable a feature. Keep unrelated features off.

## Evidence and decisions

Record the commit, UTC date, approved environment, browser and OS versions, pass or failure counts, reviewer, remaining risks and a decision for each row on the parent issue. Link the CI run and sanitized test results. Never attach real account data, secrets, provider payloads, URL fragments, dumps, raw traces or private logs.

| Capability | Automated evidence | Required before GO | Initial decision |
| --- | --- | --- | --- |
| Accounts | Mock Google with Better Auth, PostgreSQL sessions and deletion | Hosted Google callback, revocation, restore, privacy and support review | NO-GO |
| Song sync | Two browser profiles, offline conflicts, concurrent PostgreSQL writes | Hosted locks and quotas, real offline devices, local reference isolation | NO-GO |
| Snapshot links | Expiry, revocation, recipient copy and rollback | Deployed access and cache checks, abuse contact | NO-GO |
| MCP reads and drafts | SDK negotiation, selected songs, draft review, undo and disconnect | Real client identity, revocation and accessible bilingual review | NO-GO |
| Assistant speech | Fake provider, shared counters, partial retries and offline MP3 playback | Approved bounded request, billing and limit alarms | NO-GO |

A passing preview proves a build only. Both apps exclude account configuration from Vercel previews. Studio currently restricts sync and shared-song reads to localhost. **Hosted device tests require a separately reviewed private staging origin** with those guards scoped to that origin. Keep the public builds unchanged. Never use production accounts or a public callback proxy to work around a guard.

## Before staging

- [ ] Run `npm ci`, `npm run check`, `npm run test:coverage`, `npm run build` and the [production browser suites](../testing.md). Use disposable PostgreSQL for the [database checks](../testing.md#account-database-checks). Require the restore drill and both CI jobs on the exact candidate. Keep real credentials out of CI and previews. Deploy only the web and API workspaces.
- [ ] Check the web build with no account origin, an existing format-1 file and an older cached Studio. Edit and play offline, open Live Mode, export and reopen the file. Reconnect with a signed-in account and verify no upload of a local-only song. Previously opted-in songs may resume under the same verified owner.
- [ ] Confirm a separate protected HTTPS environment, dedicated users A and B, an isolated database, mock providers by default, approved quotas and an operator able to stop writers. Prepare one synthetic song with two generated cue clips and a local WAV. Never use personal recordings.
- [ ] Obtain legal review of the [data map](accounts.md#data-map), consent in English and Indonesian, storage regions, provider terms, retention and erasure. Record reviewer and date privately. Publish and test a monitored support and abuse contact before inviting users. [Security reports](../../SECURITY.md#reporting-a-vulnerability) have a separate private route.
- [ ] Rehearse breach response. Stop affected access, preserve restricted evidence, contact the incident owner, rotate exposed secrets and revoke affected sessions. Have the legal owner assess obligations and notification deadlines immediately, including the [Indonesian requirements](accounts.md#data-map). Record the response timeline privately.
- [ ] Inspect ingress, application and provider logs using synthetic markers. Exclude query strings, cookies, bearer and share headers, addresses, IDs, titles and speech. Confirm no private responses in CDN, browser or service worker caches. Record only pass or fail.
- [ ] Test quota and failure alerts for database storage, backup growth, request throttling, TTS characters, provider billing, missing jobs and restores. Use the shared Upstash counters across API replicas. Record estimated monthly database, storage, transfer, Redis, monitoring and speech spend. Stop for approval before exceeding **$5/month**. A billing alert alone does not cap charges.

## Staging sequence

Enable one dependency at a time. Restart the API after a settings change and rebuild the web app for changes to web switches. Repeat the UI paths in English and Indonesian, by keyboard and screen reader, on a phone and desktop, including Safari and Firefox. Check visible focus, spoken errors, touch targets and actual audio. Emulation alone cannot sign off these rows.

1. **Accounts.** Use a dedicated Google client with the exact HTTPS callback. Cancel once, then sign in on both devices. Verify the returned domain, secure cookie, email-only scope, sign-out, revocation of other sessions, and access denial for B. Test provider revocation separately from ClickCue session revocation.
2. **Sync.** Choose one song explicitly. Confirm that WAV bytes, local handles and directory paths never reach the service. Race two writes from the same parent on separate hosted API instances. Require one head and a recoverable conflict. Edit offline on both devices, reconnect in opposite orders and recover both copies. Test quota refusal without losing local edits.
3. **Sharing.** Open a fixed version as B, edit A's song, save B's independent copy, then revoke. Verify both the old link and clip requests fail, including from a fresh browser. Repeat with expiry. Check that B's saved copy still plays.
4. **Assistants.** Connect a real approved MCP client. Confirm the verified client domain and empty selection. Grant one song, try a different song, then grant drafts. Review and reject once, accept and undo once. Disconnect, revoke and confirm the old token cannot read or propose.
5. **Speech.** After explicit provider and cost approval only, isolate the budget and allow one five-character line such as `Ready`. Confirm a five-character delta, repeat the exact line for zero additional charge and verify a quota refusal. Compare billing after provider reporting settles. Accept the draft, sync the MP3 and play offline on the second device.
6. **Deletion.** Create a pending draft, an answered draft and unaccepted speech. Retain clips, versions, links, sessions and grants. Take the backup, delete a second project, revoke a link and delete A with fresh authentication. Count live rows before and after, check previously issued credentials and confirm B remains intact. Run cleanup twice, then perform the [restore drill](#restore-and-deletion-replay). Confirm deletion and revocation still hold before destroying the isolated copy.

## Scheduled operations

The [crontab](../../apps/api/ops/cloud.crontab) is an opt-in template for an approved, private UTC runner. Installation and external monitoring are separate deployment actions. Keep it outside web, API containers and CI. No job runs from a developer's `npm run dev`.

1. Install [daily.sh](../../apps/api/ops/daily.sh) and [snapshot.sh](../../apps/api/ops/snapshot.sh) read-only in `/opt/clickcue`. Use a dedicated unprivileged account with PostgreSQL 17 client tools, curl and a POSIX shell. Mount the encrypted off-host backup volume privately at `/mnt/clickcue` with a `.clickcue-backups` marker. Require authenticated storage, integrity checks and an independent **seven-day maximum** lifecycle for all versions, temporary files, replicas and provider snapshots. Verify on day eight. The local sweep removes dumps aged six days or more on the next run.
2. Mount libpq service and password files at the paths in the crontab with owner-only permissions. The `clickcue` service uses a direct, TLS-verified connection with read access to the dedicated database's public schema. Keep service files, keys and dumps outside source control. Reserve space for a full uncompressed restore on the encrypted volume.
3. Provide private curl configuration files under `/run/secrets`. Each contains a single `url = "https://…"` entry. For `clickcue-cleanup.curl` use the API's `/internal/account-cleanup` path and add a `header` line with the bearer authorization from the secret store. No redirects or debug logging. Use distinct success-only monitor URLs for `clickcue-backup-ok.curl` and `clickcue-cleanup-ok.curl`. Send no data with a heartbeat.
4. Test both jobs manually with the runner environment, then install the crontab. Expect backup at 02:00 UTC and cleanup at 03:00 UTC. On Vercel keep [the existing cron](../../apps/api/vercel.json) for cleanup, omit the duplicate entry and monitor the authenticated invocation and HTTP 204 in the host's logs. Account routes can be suspended by unsetting `ACCOUNT_ORIGIN` while keeping database and provider configuration for cleanup.
5. Alert the operator on nonzero exit, non-204 cleanup, absent success within the scheduled window plus one hour, unexpected backup size or failed expiry. Break a fixture connection once to verify delivery. Fix the cause and rerun. A same-day successful dump replaces its daily file atomically. Failed validation leaves the previous valid file intact. A missed backup extends the normal 24-hour data loss window. Keep rollout on hold until a fresh drill passes.

## Restore and deletion replay

Use only a trusted, integrity-verified archive and a **new isolated** database. Never give a recovery job write access to the source. No automatic promotion.

1. Freeze all writers, background jobs and incoming traffic. Verify the last committed deletion against an independently protected current replica or the surviving authoritative database. Set `PGSERVICE` to that read-only source. **If current deletion state is unavailable, incomplete or stale, stop.** The old dump cannot prove who requested deletion after it was taken.
2. Prepare a separate recovery service with a database named `clickcue_restore_<suffix>` and an empty public schema. Grant its role ownership only there. With the runner environment loaded, run `RECOVERY_SERVICE=recovery WRITERS_FROZEN=yes sh /opt/clickcue/snapshot.sh restore clickcue-YYYYMMDD.dump` with the actual daily filename.
3. The runner compares owner and project fingerprints from one current source snapshot with the restored rows. It deletes missing accounts and projects with cascades, and clears share pins in the same transaction as the restore. Sessions, share links, OAuth state, signing keys, grants, pending drafts, receipts and draft speech are excluded. Surviving users sign in and grant access again. Accepted audio is retained as song clips.
4. Verify schema and migration history against the candidate, run cleanup twice and check counts, version heads, surviving audio and negative access checks with all routes isolated. Verify the deleted account and project are absent and revoked links remain dead. Rotate credentials and require explicit review before reconnecting writers. Destroy temporary copies on failure or after the drill. Record elapsed time, lost changes and the verified deletion cutoff privately.

## Rollback

Stop at the first failed check. Disable the affected capability and its dependents in this order. Keep local project storage, backups and scheduled cleanup intact.

| API change | Web build change | Expected result |
| --- | --- | --- |
| `MCP_SPEECH_ENABLED=false` | None | No new assistant speech. Studio voice and drafts still work. |
| `MCP_DRAFTS_ENABLED=false` | None | Assistants can only read selected songs. |
| `MCP_ENABLED=false` | `STUDIO_MCP=false` | Discovery and assistant calls fail. Song sync and links remain independent. |
| `SHARING_ENABLED=false` | `STUDIO_SHARING=false` | Shared songs and clips are unavailable. Independent copies still play. |
| `SYNC_ENABLED=false` | `STUDIO_SYNC=false` | Protected project writes stop. Sign-in remains available. |
| Remove `ACCOUNT_ORIGIN` | Remove `ACCOUNT_API_ORIGIN` | Account controls disappear. Local editing, playback, export and ordinary voice stay independent. |

Switches suspend access. Revoke links, grants and sessions explicitly before re-enabling if access must end permanently. Repeat the local-only export and network check after each stage. Require a new decision for each capability before restoring access.
