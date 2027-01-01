# Project compatibility

Read [the format overview](../../README.md#mcue-format) and the [parser and writer](../../apps/web/src/lib/mcue.ts) together. Treat imported data as untrusted. Preserve existing files when changing the in-memory model.

| Boundary | Do | Avoid | Verify |
| --- | --- | --- | --- |
| Archive | Keep format 1, `project.json` and referenced `audio/<key>.mp3` clips. Use `cleanProject` before writing. | Renaming fields silently or keeping an audio key when its clip is missing. | Round-trip a file with and without rendered cues. Compare song data and clips, allowing for a changed timestamp. |
| Input validation | Keep archive, JSON, audio-entry and reference-count bounds, entry filters and gain/offset clamps in the parser. | Trusting arbitrary ZIP paths, unsupported versions or unbounded input. | Test rejected archives and sanitized records separately. A failure must preserve the open song. |
| References | Preserve legacy single-reference migration and SHA-256 deduplication. Store metadata, offset and gain only. | Saving a recording, device handle, waveform or session mute in the archive. | Reconnect a renamed matching file, reject a wrong file and import a duplicate. |
| Device state | Keep autosave in `kv`, speech in `tts` and handles in `handles` in [IndexedDB](../../apps/web/src/lib/storage.ts). | Treating local storage as a portable backup or assuming file permission persists. | Reload offline, deny handle access and test manual reconnection. |
| Voice cache | Use [cueCacheKey](../../apps/web/src/lib/tts.ts) with normalized text, language, voice and speaking rate. | Reusing stale speech after a settings change or silently regenerating missing audio. | Reopen a rendered cue without a network request. Change the voice and recheck its validity. |

Before leaving Studio for Google, await [the redirect save](../../apps/web/src/components/studio/hooks/useProjectSave.ts). Keep the current project and its rendered clips in the same IndexedDB transaction. On failure stay in Studio and offer a `.mcue` backup. Account operations must leave reference files and handles on the device. Exercise [the account checks](../testing.md#studio-accounts) when changing autosave or redirect behavior.

Validate optional cue ticks as integers from 1 to 959. Omission means zero. Preserve ticks across autosave, clipboard and archive round trips. Timing changes keep the same speech key. Snap and loop controls stay in memory. See the [rollback example](../../README.md#mcue-format).

Project history stays in memory. Keep selection, undo stacks and render bindings out of autosave and archives. Check content-addressed cue keys against the speech inputs on load and preserve legacy opaque clip IDs on their original snapshots. A failed import must leave history intact. See [Editor history](../architecture.md#editor-history).

Keep [sync records](../../apps/web/src/lib/syncStore.ts) in `clickcue-sync`, keyed by account and song. Do not upgrade the editor database for sync. Keep network waits outside local autosaves. Exercise [offline reload and account switching](../../apps/web/e2e/sync.spec.ts) when changing the queue. Pass a recovered project to `loadProject` without an intervening await. Test [edits during recovery](../../apps/web/tests/cloudRecovery.test.ts) and [restoring cue audio](../../apps/web/e2e/cloud-recovery.spec.ts).

Keep [assistant preview](../../apps/web/src/lib/draftReview.ts) read-only. On acceptance compare the open song, sync record and stored autosave. Match [speech inputs](../../apps/api/src/contracts/speech.ts) and verify [draft MP3s](../../apps/web/src/lib/draftSpeech.ts) in memory. Save the accepted recordings and pending answer beside the autosave in one transaction. Keep receipts out of project files and history. Use one editor edit and verify [offline reconnect and undo](../../apps/web/e2e/drafts.spec.ts).

Keep [shared song previews](../../apps/web/src/lib/sharing.ts) read-only. Give copies a fresh ID and recheck access after downloading clips. Compare the inspected autosave inside the same IndexedDB transaction as the replacement. Test [concurrent saves and revocation](../../apps/web/e2e/sharing.spec.ts).

Studio builds with only the [contract directory](../../apps/api/src/contracts). Keep even type imports inside that directory independent of NestJS and Zod. The production [wire format](../../apps/api/src/contracts/song.ts) explicitly selects fields on both sides. Check [request captures](../../apps/web/tests/cloudApi.test.ts) and bump the wire schema for changes. When a song field is added, `apps/prototype` stops type-checking until [songPayload.ts](../../apps/prototype/src/songPayload.ts) says whether [project sync](../cloud/sync.md#versions) sends it. Raise `SONG_SCHEMA` there in the same change. If it is sent, show it in the [share preview](../cloud/sharing.md#what-a-link-shows). AI assistants never see a new field unless it is added to `describeSong` in [song-view.ts](../../apps/api/src/contracts/song-view.ts).

For a proposed schema change, document examples before and after, old-reader behavior, migration, validation, recovery and rollback. Discuss breaking changes before editing the writer. Keep old fixtures and add tests before changing defaults. See the [project skill](../../.agents/skills/clickcue-project-format/SKILL.md).
