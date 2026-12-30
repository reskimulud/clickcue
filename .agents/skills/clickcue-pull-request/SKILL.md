---
name: clickcue-pull-request
description: Use when creating a branch, committing, publishing or reviewing a ClickCue pull request or cleaning up after an authorized merge. Not for writing or testing the change itself.
---

# Publish a focused contribution

Complete [issue intake](../../../docs/agents/workflow.md) and follow [Git conventions](../../../CONTRIBUTING.md#commit-messages-and-branches). Confirm the contributor's requested action, repository, head and base before writing.

1. Inspect the branch and local changes. Keep the requested existing branch or create a topic branch from upstream `development` and target `development`. Reserve `main` for releases from the same repository’s `development` branch. Push to the appropriate fork for external contributions.
2. Stage only the intended files. Review each diff, check whitespace and write focused conventional commits. Consult [verification](../clickcue-testing/SKILL.md).
3. When authorized, push and create or refresh the correct PR with the [template](../../../.github/PULL_REQUEST_TEMPLATE.md). Match the full diff, issue scope and current test results. Verify the head SHA and CI as described in [reading results](../clickcue-testing/SKILL.md#read-results-not-logs).
4. Return the PR URL and pending checks. Stop for review. Only with explicit approval, follow [review and closure](../../../docs/agents/workflow.md#review-and-closure). Report the verified merge commit and branch status if cleanup was requested.

**Example.** A PR that addresses only a reproduction test uses `Refs #123`. Use `Closes #123` for the complete resolution. Do not close an entire roadmap phase after one child task.
