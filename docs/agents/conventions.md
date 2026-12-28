# Engineering conventions

Use [the source tree](../architecture.md#web-source-tree) to place new code and [contributor conventions](../../CONTRIBUTING.md#project-conventions) for anything not covered here. Run npm workspace scripts from the root using Node 26. CI pins the exact version in [ci.yml](../../.github/workflows/ci.yml). Use `npm ci` for a clean setup. Discuss new runtime dependencies first. Pin approved versions and review the lockfile diff.

| Area | Do | Avoid | Verify |
| --- | --- | --- | --- |
| Modules | Use strict TypeScript, narrow unknown input and handle promises explicitly. | Unexplained `any`, lint suppression, swallowed failures and unrelated reformatting. | Typecheck both workspaces and run lint and formatting checks. |
| App Router | Keep metadata, static parameters and composition in routes. Put interactivity behind a narrow client boundary. | Reading browser globals at module load or turning a layout into a client component for one control. | Read the installed Next.js guide first, run a production build and check hydration. |
| Feature ownership | Use PascalCase components, `useCamelCase` hooks and camelCase helpers. Keep feature hooks in `components/<feature>/hooks`. Promote genuinely shared UI to `components/`. | Putting playback ownership in a button or a mode-specific component that unmounts on switching views. | Navigate between modes and confirm selection, zoom and mix survive. |
| Styles | Import the route CSS entry in order. Keep responsive overrides last and shared controls scoped. | Global overrides for a single panel or notices that shift the layout. | Compare screenshots and test horizontal timeline scroll and vertical reference scrolling with a fixed inspector. |
| Language | Edit the matching [catalog](../../apps/web/src/content/i18n). Keep English keys and matching Indonesian placeholders, including ARIA labels. | Hardcoded UI strings or changing an existing tutorial slug for a translation. | Test both locales, language persistence, blocked storage and localized accessible names. |
| Interaction | Support keyboard, pointer and touch. Restore focus after a dialog and protect typing from transport shortcuts. | Hover-only actions and trapping focus after closing. | Check Tab, Escape, zoom, mobile layout and axe. |
| API | Follow the [API skill](../../.agents/skills/clickcue-api/SKILL.md) for NestJS feature modules, controllers, DTO validation, models and injectable services. Use explicit `.js` relative imports in API TypeScript. | Bypassing rate limits, changing error bodies silently or relying on extensionless ESM resolution. | Run route injection and mocked service tests plus a production build. |

## Keep modules focused

Follow the [file limits](../testing.md#file-size-guidelines) implemented by [check-structure.mjs](../../scripts/check-structure.mjs). Extract a cohesive responsibility such as a mixer channel or a chapter when a file grows. Do not compress code, split arbitrarily or raise limits to pass CI. Run `npm run check:structure`. Update the owning guide when changing a rule.
