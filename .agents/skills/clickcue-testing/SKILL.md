---
name: clickcue-testing
description: Choose local and CI checks, diagnose failures and collect evidence for a ClickCue contribution.
---

# Verify a change

Complete [intake](../../../AGENTS.md). Consult [the test matrix](../../../docs/testing.md) with Node 26 and installed workspace dependencies. Use the repository root and inspect the diff first.

1. Reproduce a bug with the narrowest test. Choose focused web, API, audio or compatibility tests from the relevant skill. For documentation, check paths, anchors, command names, examples, YAML form structure and consistency across agent entry points.
2. Before a PR, run `npm run check` and separately `npm run test:coverage`. Check zero lint warnings, file limits and at least 80% line coverage independently for web libraries and API source.
3. Run `npm run build` before `npm run test:e2e`. See the testing guide for browser installation, filtered runs, the scheduled matrix and device-only checks.
4. Record actual commands and results, reviewed visual changes, failures and skipped tests with reasons. Investigate flaky tests, missing fonts and unexpected network calls. Never lower a threshold or update snapshots just to get a pass.

**Example.** If only desktop Chromium ran, state that scope. Verify mobile, Firefox and WebKit outcomes in CI before claiming those passed. Do not infer physical device coverage.
