# Contributing to ClickCue

Thanks for taking the time to contribute! This guide covers how to set up the repo, what we expect in a pull request, and how contributions are licensed.

By participating in this project you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md). For security issues, please follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Ways to contribute

- Report bugs with the bug report template (include logs, but **never paste API keys or `.env` contents**).
- Suggest features or UX improvements using the feature request template.
- Improve docs, translations (English/Indonesian), tests, or accessibility.
- Submit pull requests for open issues. For larger changes, open an issue first so we can agree on the approach.

## Start with an issue

Search [open issues](https://github.com/reskimulud/clickcue/issues) and active PRs before starting. Read the issue, recent comments, assignees and dependencies. Anyone can offer to work on an existing report, including its author. If someone is already working on it, coordinate in the thread before duplicating the effort.

If there is no issue, we recommend opening one first. Discuss larger changes before implementation. Always use the [issue chooser](https://github.com/reskimulud/clickcue/issues/new/choose) for new public reports. Choose **Bug report** for broken behavior, **Feature request** for a new capability or **Documentation or maintenance** for docs, tests, refactoring, CI and tooling. If using an API, follow the [same form fields](.github/ISSUE_TEMPLATE) and required answers. Use [SECURITY.md](SECURITY.md) privately for vulnerabilities.

When using an AI agent, supply the issue link or number up front. Otherwise the agent must ask whether an issue exists and wait for your response before planning or changing anything. If you have none, it should recommend filing one and wait for your decision. Questions and reviews that change nothing need no issue. See [the interactive workflow](docs/agents/workflow.md) and [agent handbook](docs/agents/README.md).

## Development setup

Use Node.js 26 and npm. CI pins Node.js 26.15.1.

```bash
git clone https://github.com/reskimulud/clickcue.git
cd clickcue
npm ci
npm run dev
```

Open [Studio](http://localhost:3000/studio) and check [API health](http://localhost:3001/health). Press Ctrl+C to stop both services. The editor works without env files. When you configure local PostgreSQL in `apps/api/.env`, `npm run dev` applies pending migrations. Use `npm run dev:https` to include Caddy.

See [local development](docs/local-development.md) for Windows, PostgreSQL, Prisma, Google sign-in and the optional voice key. Keep secrets in `apps/api/.env`. Never commit credentials or local env files.

## Project conventions

- **No new runtime dependencies without discussion** — packages are pinned exactly and the dependency tree is kept small on purpose.
- **TypeScript strict mode** is on. Keep API code ESM (`"type": "module"`) with explicit `.js` extensions on relative imports.
- **Keep the scope of a PR tight** — one feature or fix per PR. Avoid drive-by refactors.
- **UI text is bilingual** — add new strings to the matching [feature catalog](apps/web/src/content/i18n) for both English (`en`) and Indonesian (`id`).
- **Tech notes**:
  - Next.js version has breaking changes from older releases — read the relevant docs in `node_modules/next/dist/docs/` before changing Next.js APIs.
  - Project data lives in the browser (IndexedDB + `.mcue`). Do not add server-side storage of user projects/audio without an explicit design discussion.
  - Reference audio must stay local (never uploaded).
- Use Prettier for JS, TS and CSS. Run `npm run format` to apply the shared style and review your diff.
- Keep components focused on a single responsibility. Split by behavior or UI section when a file becomes hard to follow. See the [file size guidelines](docs/testing.md#file-size-guidelines).

### Web folder structure

Keep routes and ordered styles in `app/`, feature components and hooks in `components/<feature>/`, bilingual content in `content/` and shared logic in `lib/`. See the [source tree and feature boundaries](docs/architecture.md#web-source-tree) for examples and state ownership.

## Tests and checks

Run these checks from the repository root before opening a pull request.

```bash
npm run check
npm run test:coverage
npm run build
npx playwright install --with-deps --no-shell chromium firefox webkit
npm run test:e2e
```

Install browsers once and after Playwright upgrades. CI runs `verify` on pull requests and pushes to `development` and `main`. Only pull requests into `development` run the browser suite. The [testing guide](docs/testing.md) explains the suites, local setup and how to review failures.

If your change affects UI or API behavior, add or update tests (web tests use `node --import tsx --test`, API tests use the same runner). For API changes, verify `npm run dev` still starts both apps and, when relevant, that logs show the expected error paths.

## Commit messages and branches

### Branches

For a new branch, start from the current upstream `development`. Use **`<type>/<issue-number>-<short-description>`**. Use the actionable upstream issue number without `#`. Write the description in lowercase English with hyphens. For explicitly agreed work without an issue, omit the number and hyphen, for example `docs/clarify-setup`. Never invent an issue number.

| Type | When to use it | Example branch |
| --- | --- | --- |
| `feat` | New capability | `feat/123-cue-selection` |
| `fix` | Correct existing behavior | `fix/124-restore-cue-mute` |
| `docs` | Documentation or guidance | `docs/13-ai-agent-guardrails` |
| `refactor` | Internal restructuring with unchanged behavior | `refactor/125-split-track-controls` |
| `perf` | Measured performance improvement | `perf/126-reuse-decoded-buffers` |
| `test` | Coverage or fixtures | `test/127-cover-section-jumps` |
| `ci`, `build`, `chore` | Automation, build configuration or maintenance | `ci/128-check-forms` |

Use the dominant change for the branch type. Keep follow-ups on the agreed branch even if it predates this convention. External contributors typically fetch from `upstream` and push to their fork at `origin`. Verify remotes first. For example, in a fork with these remotes and an agreed task for issue 13, start with the following.

```sh
git status -sb
git fetch upstream development
git switch --no-track -c docs/13-ai-agent-guardrails upstream/development
```

For a maintainer clone with the upstream repository at `origin`, use `origin` instead of `upstream`. Work on a topic branch. Keep it current before review and never force-push a shared branch.

### Commit messages

Use **`<type>(<scope>): <imperative summary>`** for authored commits and PR titles. Choose the type for each commit from the table above. Use a short lowercase scope such as `studio`, `audio`, `web`, `api`, `i18n`, `agents` or `github`. Write the subject in English, start with an imperative verb, omit the final period and aim for 72 characters or fewer. Keep one logical change per commit.

Use a blank line before an optional body explaining why, trade-offs or migration steps. Use a separate `Refs #123` footer to link work without closing the issue. Reserve closing keywords for the PR body. For approved incompatible changes, use `!` before the colon and a `BREAKING CHANGE:` footer describing impact and migration. Never put private report details or secrets in Git history.

```text
fix(audio): apply cue mute when restarting playback

Initialize the cue bus from the session mix so the first beat respects mute.

Refs #123
```

Prefer `docs(agents): explain issue intake for contributors` over `update stuff`. The branch and commit conventions guide authors and reviewers. GitHub-generated merge subjects keep their default format.

## Pull request checklist

Use the [pull request template](.github/PULL_REQUEST_TEMPLATE.md). Target upstream `development`. Only release PRs from this repository’s `development` branch can merge into `main`. Keep the description current when adding commits.

- [ ] Link the issue with `Closes #123` for a full resolution or `Refs #123` for partial work. Explain an agreed exception if there is no issue.
- [ ] Summarize scope, risks, verification evidence and remaining acceptance criteria.
- [ ] Report checks including coverage, build and relevant browser tests. Explain any skipped checks.
- [ ] Add regression tests or manual verification, and sanitized screenshots for UI changes. Check both languages.
- [ ] Review staged files for secrets and personal data. Update affected docs, templates and agent guidance together.

Wait for maintainer approval before merging. Verify the merge before any authorized branch cleanup. See [review and closure](docs/agents/workflow.md#review-and-closure).

## Licensing of contributions

ClickCue is released under the [MIT License](LICENSE).

By submitting a contribution (pull request, patch, or any other form), you confirm that:

1. You are the author of the work and have the right to submit it.
2. Your contribution is licensed to the project under the MIT License, and it may be distributed as part of ClickCue under the project's current license.
3. You grant the project maintainer permission to relicense your contribution as part of future versions of ClickCue (for example, if the project's license ever changes). Your copyright is retained; you will be credited through the git history.

If you are contributing on behalf of an employer or organization, make sure you have permission to submit the work under these terms. For substantial corporate contributions, open an issue first so we can arrange a simple written agreement.

## Questions

Open a GitHub issue or reach the maintainer at [reski.mulud@gmail.com](mailto:reski.mulud@gmail.com).
