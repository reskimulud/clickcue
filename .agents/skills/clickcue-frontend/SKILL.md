---
name: clickcue-frontend
description: Use when changing ClickCue routes, Studio components, bilingual copy, accessibility or CSS. Not for playback timing, project files or the voice API.
---

# Change a web surface

Complete [issue intake](../../../AGENTS.md) and read [web instructions](../../../apps/web/AGENTS.md) and [conventions](../../../docs/agents/conventions.md). Identify the affected route, input methods and supported sizes.

1. Reproduce the existing interaction. Trace the route to the owning component, hooks, catalog and ordered stylesheet. Read the relevant installed Next.js documentation.
2. Keep state with the owning feature. Reuse shared controls. Add English and Indonesian copy and accessible names with matching placeholders. Keep server rendering safe.
3. Exercise keyboard, touch, focus return, viewport overflow and both languages. Rebuild before Playwright. Run `npm run test:a11y` and `npm run test:visual` for UI changes plus the affected browser spec.
4. Report which states, viewports and locales were exercised. Include sanitized evidence for intentional differences. Stop before accepting unexplained snapshot changes.

**Example.** For a new Studio button, check the English and Indonesian accessible names, keyboard activation, mobile reachability and both mode transitions. Do not hide the button on small screens just to pass a layout check.
