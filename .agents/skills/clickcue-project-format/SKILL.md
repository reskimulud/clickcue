---
name: clickcue-project-format
description: Use when changing .mcue serialization, legacy import, IndexedDB recovery, local references or cue cache compatibility. Not for UI changes that leave stored data alone.
---

# Protect portable projects

Complete [intake](../../../AGENTS.md) and read [project compatibility](../../../docs/agents/project-format.md). Work on copies of sanitized fixtures. Use an isolated browser profile.

1. Identify the reader, writer, stored version, migration path and any data that should stay device-local. Before changing the schema, describe old-reader behavior, migration and what happens to new files after a rollback.
2. Add round-trip and failure tests. Inspect archive entries, metadata, clip reuse and fingerprint matching. Keep old fixtures intact.
3. Run `npm test -w @clickcue/web`, rebuild and run `npm run test:e2e -- --project=chromium editor.spec.ts offline.spec.ts reference-audio.spec.ts`. Verify offline playback and a failed import with an existing song.
4. Report compatibility, expected data changes, recovery and remaining risks. Pause if old projects would lose data or if a proposed format requires embedding a recording.

**Example.** For a new reference setting, import a legacy single reference, check the default, save and reconnect the same file. Do not infer identity from its filename.
