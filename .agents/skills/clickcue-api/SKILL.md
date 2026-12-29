---
name: clickcue-api
description: Use when building, refactoring or testing the NestJS API in apps/api, including Fastify routes, accounts, Prisma, voice providers and quotas.
---

# Build a NestJS feature

Follow [intake](../../../AGENTS.md), [API rules](../../../apps/api/AGENTS.md) and [privacy rules](../../../docs/agents/security.md), including [MCP](../../../docs/cloud/assistants.md#connection-api). Trace the caller and preserve the HTTP contract. Discuss public contract changes first.

## Structure

Follow the [account module](../../../apps/api/src/accounts/account.module.ts). Use only needed layers.

- Register controllers and injectable providers in a feature `*.module.ts`. Import the module in [AppModule](../../../apps/api/src/app.module.ts). Use constructor injection with explicit `@Inject` for tsx and relative ESM `.js` imports.
- Map each route and method with Nest decorators in `*.controller.ts`. Keep HTTP inputs, cookies, redirects and status codes here. Return typed results. Use Fastify response passthrough only when necessary.
- Define input DTOs in `*.dto.ts`. Validate untrusted data at runtime with pipes or typed parsers and forward only allowed fields. Types cannot validate JSON.
- Keep business rules, transactions and provider calls in injectable `*.service.ts` classes. Inject database or store providers. Keep Fastify objects out of services.
- Define stored models in the [Prisma schema](../../../apps/api/prisma/schema.prisma). Derive narrower domain and response types in `*.model.ts` as needed. Select public fields explicitly at runtime.
- Use guards for shared access checks, middleware for common headers and exception filters for safe error mapping. Keep these scoped to the affected routes.

Lock owner then project for sync writes. Check [quotas](../../../docs/cloud/sync.md#limits-and-cost) before commit. Prune and update [link expiry](../../../docs/cloud/sharing.md#snapshot-api) under the project lock. Never log or store raw codes.

Prefer Node.js and installed tools for [`npm run dev`](../../../docs/local-development.md). Keep Caddy optional and auto-migration local. Require HTTPS and separate migrations in production.

## Verify

1. Test services and Fastify validation, status, headers and errors. Verify rejected requests skip protected work. Mock provider calls and use synthetic data.
2. For voice changes, check missing configuration, rate and daily limits, memory and mocked Redis counters, and provider errors. A 429 must make zero Google calls.
3. For account changes, run the [PostgreSQL checks](../../../docs/testing.md#account-database-checks). Verify disabled settings, session expiry, ownership, revocation and shared limits. Keep local playback and voice requests independent.
4. Run `npm test -w @clickcue/api`, `npm run build -w @clickcue/api` and verify dev startup. Run web tests for client contract changes. Report results and mocked boundaries. Stop if real keys, private data or billable calls are needed.
