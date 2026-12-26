# Working on ClickCue

## First action for every new contribution

**Before planning, investigating or starting work, ask the contributor whether there is an open GitHub issue and wait for their reply.** Skip the question when they supplied an issue number, link or attachment, or are continuing the same identified issue. Follow the [interactive issue workflow](docs/agents/workflow.md#first-interaction), including its private security route.

> Is there an open GitHub issue for this change? Please share its link or number, or let me know if there isn't one yet.

If none exists, recommend filing one first. Offer the matching [issue form](.github/ISSUE_TEMPLATE) and wait for the contributor's decision. Always use a form when creating a public issue, including through an API. Never infer consent to post. If interaction is unavailable, return the question and pause.

Read the issue, discussion, related work and blockers. Confirm scope and acceptance criteria before proposing work. The reporter and implementer can differ. An issue does not grant permission to perform external actions. A planning request ends with the plan until approval.

## Start here after intake

1. Read [CONTRIBUTING.md](CONTRIBUTING.md), the [product boundaries](docs/agents/product.md) and [architecture](docs/architecture.md). Review [security](docs/agents/security.md) before handling data, logs or provider settings.
2. Inspect the branch, working tree and upstream base. Preserve other people's changes. Check [the Git conventions](CONTRIBUTING.md#commit-messages-and-branches) before choosing a branch or writing a commit.
3. Read the scoped instructions for [web](apps/web/AGENTS.md) or [API](apps/api/AGENTS.md) when touching that workspace. For cross-workspace work, read both. Apply local details within their scope. Resolve conflicting product requirements with the maintainer before editing.
4. Select the relevant [skills](docs/agents/README.md#skill-index). Open their `SKILL.md` files directly if the tool does not discover them. Follow the [engineering conventions](docs/agents/conventions.md).
5. Identify affected tests and verification steps before making focused changes. Check the [testing guide](docs/testing.md) and the [actual workflow](.github/workflows/ci.yml).

## Invariants

- Support WAV **input** and local playback. WAV and stem **export** are permanently out of scope. Preserve the [portable project format](docs/agents/project-format.md) and offline use.
- Reference recordings stay on the device. Never post private files, secrets or personal data. Use approved fixtures and mocked provider calls. Keep provider keys on the server.
- Preserve English and Indonesian UI, accessible keyboard and touch controls and editor state across mode switches. Check [audio timing and cleanup](docs/agents/audio-engine.md) for playback changes.
- Use Node 26, npm workspaces and strict TypeScript. Discuss runtime dependencies first. Fix warnings and respect repository size limits. Avoid disabling checks, weakening tests or replacing screenshot baselines to hide failures.

## Finish within scope

- Run the applicable checks in [the testing skill](.agents/skills/clickcue-testing/SKILL.md). Report the actual commands, failures, skipped checks, environment limits and manual verification. Browser simulation cannot prove physical audio behavior.
- Keep user-facing docs, environment examples and agent instructions current in the same change. See [maintenance](docs/agents/README.md#maintenance).
- Use the [PR template](.github/PULL_REQUEST_TEMPLATE.md) and the [review workflow](docs/agents/workflow.md#review-and-closure). Never merge without approval or delete a branch before verifying the merge and authorization.
