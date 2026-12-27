<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## ClickCue web workspace

Start with [the root instructions](../../AGENTS.md) and complete issue intake once for the current task. Follow [the web conventions](../../docs/agents/conventions.md) and the skill that the root table lists for your change.

- Resolve the installed Next.js docs from this workspace. npm may hoist them to the repository root. Preserve both managed blocks above.
- Keep browser-only logic in client components, effects or guarded helpers. Keep route metadata and static parameters server-safe. Use the shared locale hook and both feature catalogs.
- Check [audio](../../docs/agents/audio-engine.md) for playback changes and [project compatibility](../../docs/agents/project-format.md) for changes to saved data. Rebuild before browser checks and keep reference files local.
