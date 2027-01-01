---
name: clickcue-testing
description: Use when choosing or running checks, reading test or CI results, diagnosing a failure or changing docs, tests or CI. Not needed while only reading or planning.
---

# Verify a change

Complete [intake](../../../AGENTS.md). Consult [the test matrix](../../../docs/testing.md) with Node 26 and installed workspace dependencies. Use the repository root and inspect the diff first.

1. Reproduce a bug with the narrowest test. Run [one test file](../../../docs/testing.md#run-less-while-working) or `npm run test:quick` while working. Choose focused web, API, audio or compatibility tests from the relevant skill. For documentation, run `npm run check:structure` for links and size limits and check command names, examples, YAML form structure and consistency across agent entry points.
2. Before a PR, run `npm run check` and separately `npm run test:coverage`. Check zero lint warnings, file limits and at least 80% line coverage independently for web libraries and API source.
3. Run `npm run build` before `npm run test:e2e`. See the testing guide for browser installation, filtered runs, the extended local matrix and device-only checks.
4. Record actual commands and results, reviewed visual changes, failures and skipped tests with reasons. Investigate flaky tests, missing fonts and unexpected network calls. Never lower a threshold or update snapshots just to get a pass.

If a tool is missing, follow [the tool guide](../../../docs/agents/tools.md) before installing or skipping anything.

## Read results, not logs

1. Check the exit code first. Lint warnings, file limits, coverage below 80% and failed tests already make a check fail.
2. On success, record the command, exit code and pass and skip counts. Do not read the rest. Investigate if no tests ran or a skip is unexpected.
3. Send long output to an ignored file, for example `npm run check > check.log 2>&1; echo "exit=$?"`. Do not pipe a check to `tail` or `grep`, which hides its exit code.
4. On failure, search the file for the first failing test, its assertion and location. Read further only if the cause is still unclear.
5. In CI, confirm the status and head SHA with `gh run view <id> --json conclusion,headSha,jobs --jq '{conclusion, headSha, jobs: [.jobs[] | {name, conclusion}]}'`. If it failed, read `gh run view <id>`. If that is not enough, save `gh run view <id> --log` to an ignored file and search it. Without `gh`, use the [public API](../../../docs/agents/tools.md#github-without-gh).
6. Never print a full CI log or `--log-failed` in the conversation. Here `--log-failed` can return the whole job.

**Example.** If only desktop Chromium ran, state that scope. Verify mobile, Firefox and WebKit outcomes in CI before claiming those passed. Do not infer physical device coverage.
