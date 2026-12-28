# Working on ClickCue

## Intake

**Before planning, investigating or changing anything, ask whether there is an open GitHub issue and wait for the reply.** Skip the question when the contributor supplied an issue or is continuing the same one. Follow the [first interaction](docs/agents/workflow.md#first-interaction), including its private security route.

> Is there an open GitHub issue for this change? Please share its link or number, or let me know if there isn't one yet.

- Questions, explanations and reviews that change no files and publish nothing need no issue. Ask for one as soon as the request turns into a plan or a change.
- Without an issue, recommend filing one and wait for the decision. Always use the matching [form](.github/ISSUE_TEMPLATE), including through an API. Never infer consent to post. If nobody can answer, return the question and pause.
- Read the issue, discussion, related work and blockers. Confirm scope and acceptance criteria before proposing work. An issue does not authorize external actions. A planning request ends with the plan until approval.

## Load only what the task needs

| Change | Read first |
| --- | --- |
| Issue or scope not settled | [onboarding skill](.agents/skills/clickcue-onboarding/SKILL.md) |
| UI, styles or copy | [web rules](apps/web/AGENTS.md), [frontend skill](.agents/skills/clickcue-frontend/SKILL.md) |
| Playback, mixer or timing | web rules, [audio skill](.agents/skills/clickcue-audio/SKILL.md) |
| Saving, import or offline | web rules, [project format skill](.agents/skills/clickcue-project-format/SKILL.md) |
| NestJS API, accounts, Prisma or voice | [API rules](apps/api/AGENTS.md), [API skill](.agents/skills/clickcue-api/SKILL.md) |
| Tests, CI or docs | [testing skill](.agents/skills/clickcue-testing/SKILL.md) |
| Branch, commit or PR | [pull request skill](.agents/skills/clickcue-pull-request/SKILL.md) |

- Start with one skill. Add another only when the change crosses into its area. Use personal or third-party skills only if the contributor asks.
- Open a guide when the current step needs it and read the relevant section. Use [architecture](docs/architecture.md) to find where code belongs, [conventions](docs/agents/conventions.md) before writing code, [product boundaries](docs/agents/product.md) before proposing a feature and [security](docs/agents/security.md) before handling data, logs or provider settings.
- Search before reading. Never open `package-lock.json` or print a full CI log. Do not truncate source or diffs you rely on.
- If a tool is missing, follow [the tool guide](docs/agents/tools.md). Never install one without permission.

## Keep changes simple

- Build only what the acceptance criteria need. Take the first option that fully works: skip, reuse, platform or framework feature, installed dependency, minimum new code.
- Extract shared code at the third occurrence, when it changes for the same reason.
- For a bug, check every caller and fix the shared cause once. Report unrelated cleanups instead of including them.
- Before finishing, remove each new file, export or option that no criterion needs.
- Simplicity never removes bilingual copy, accessibility, input validation, support for older projects or regression tests.

## Invariants

- WAV **input** and local playback are supported. WAV and stem **export** are permanently out of scope. Preserve the [portable project format](docs/agents/project-format.md) and offline use. Resolve conflicting product requirements with the maintainer before editing.
- Reference recordings stay on the device. Never post private files, secrets or personal data. Use approved fixtures, mock provider calls and keep provider keys on the server.
- Preserve English and Indonesian UI, keyboard and touch access, and editor state across mode switches. Check [audio timing and cleanup](docs/agents/audio-engine.md) for playback changes.
- Use Node 26, npm workspaces and strict TypeScript. Discuss runtime dependencies first. Fix warnings and respect file size limits. Never disable checks, weaken tests or replace screenshots to hide a failure.

## Finish

- Inspect the branch and working tree before editing and preserve other people's changes.
- Run the applicable checks. Report commands, failures, skipped checks and manual verification. Browser simulation cannot prove physical audio behavior.
- Update affected docs, environment examples and agent guidance in the same change. Follow [maintenance](docs/agents/README.md#maintenance) when a rule changes. Commit, push or publish only when asked. Never merge without approval.
