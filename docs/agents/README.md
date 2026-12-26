# Agent handbook

Read [AGENTS.md](../../AGENTS.md) first. Its [issue conversation](workflow.md#first-interaction) precedes planning and work. After intake, use [architecture](../architecture.md) for ownership, [product](product.md) for scope, [conventions](conventions.md) for implementation and [testing](../testing.md) for current checks.

## Entry points

| Tool | How to start from a fresh checkout |
| --- | --- |
| Codex | Start in the repository. Check that root and applicable nested `AGENTS.md` files are loaded. Request a skill by name, for example `$clickcue-audio`, when available. |
| Claude Code | [CLAUDE.md](../../CLAUDE.md) imports the root instructions. Follow the workspace links and read the relevant procedures manually. |
| GitHub Copilot | Where repository instructions are enabled, [copilot-instructions.md](../../.github/copilot-instructions.md) points to the same intake. Issue-assigned work uses that issue as input. |
| Cursor or other agents | Use the root instructions if supported. Otherwise prompt the tool to read `AGENTS.md` first, follow scoped instructions and open the selected skill files. |

Discovery depends on the tool version, settings and working directory. Confirm what loaded. The tracked files in `.agents/skills/<name>/SKILL.md` are the shared procedures. Reading them directly works without installing plugins or copying rules into tool-specific directories. An agent with no way to ask a required question should pause for a human response.

## Skill index

| Task | Procedure |
| --- | --- |
| Start a contribution or pick up a reported issue | [clickcue-onboarding](../../.agents/skills/clickcue-onboarding/SKILL.md) |
| UI, CSS, localization, accessibility or tutorial | [clickcue-frontend](../../.agents/skills/clickcue-frontend/SKILL.md) |
| Playback timing, mixer, demo or audio lifecycle | [clickcue-audio](../../.agents/skills/clickcue-audio/SKILL.md) |
| Voice requests, limits, provider or Fastify | [clickcue-api](../../.agents/skills/clickcue-api/SKILL.md) |
| Save, import, recovery, offline files or compatibility | [clickcue-project-format](../../.agents/skills/clickcue-project-format/SKILL.md) |
| Choose checks, reproduce a failure or review evidence | [clickcue-testing](../../.agents/skills/clickcue-testing/SKILL.md) |
| Branch, commit, publish or review a PR | [clickcue-pull-request](../../.agents/skills/clickcue-pull-request/SKILL.md) |

Combine procedures when ownership crosses boundaries. For example, an incorrect mute button needs both the UI and audio procedures. Keep the same issue context throughout.

## Maintenance

The author changing a rule updates its owning document and affected links in the same PR. Reviewers check the following before merge.

- [ ] Product, storage or privacy decisions match the README, [format](project-format.md) and [security](security.md) guides.
- [ ] Changed paths, clock behavior or ownership match [architecture](../architecture.md) and [audio](audio-engine.md).
- [ ] Commands, limits and examples match package scripts, CI, contributor guidance and skill references.
- [ ] All entry points reach the same intake and verification steps. Preserve Next.js managed blocks. Remove stale copies of rules.
- [ ] Check relative links and examples from a clean checkout. Record which tool integrations were tested directly and which were reviewed manually.
