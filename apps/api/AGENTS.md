# ClickCue API

Start with [the repository instructions](../../AGENTS.md) and complete issue intake once for the current task. Read [the API skill](../../.agents/skills/clickcue-api/SKILL.md) and [security boundaries](../../docs/agents/security.md).

- Organize routes by feature as in [AccountModule](src/accounts/account.module.ts). Keep controllers thin. Validate DTOs at runtime, put business logic in injected services and use explicit models for public data. Keep access checks in guards and persistence in API providers.
- For voice requests keep normalization in [limits.ts](src/tts/limits.ts), provider behavior in [the service](src/tts/tts.service.ts) and counters in [the store](src/tts/counter.store.ts). Preserve explicit injection and ESM `.js` imports.
- Keep Prisma, migrations and account secrets in the API. Keep voice requests independent of accounts and PostgreSQL. Never send project archives or reference recordings through it. Check both the in-memory and mocked Redis paths.
- Run `npm test -w @clickcue/api` from the repository root. Verify Fastify routes, validation, error mapping and the production build. Update [the API example](.env.example) and README together for environment changes.
