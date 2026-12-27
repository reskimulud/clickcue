---
name: clickcue-api
description: Use when changing the NestJS voice API, Fastify routes, input validation, provider failures, quotas or counter storage. Not for playing or caching speech in the browser.
---

# Verify a voice request

Complete [intake](../../../AGENTS.md), read [API instructions](../../../apps/api/AGENTS.md) and follow [privacy rules](../../../docs/agents/security.md). Use test-only environment values and mocked fetch.

1. Trace the web request through validation, controller, service and counter store. Compare the expected response with the client contract.
2. Reproduce with Fastify injection. Cover invalid text and voice settings, missing configuration, rate and daily limits, counter failures and provider errors where applicable.
3. Check safe responses and call counts. Run `npm test -w @clickcue/api` and `npm run build -w @clickcue/api`. Run web tests for contract changes. Confirm development startup as described in CONTRIBUTING.
4. Report status codes and which boundaries were mocked. Stop if real keys, user data or a billable request appear necessary. Discuss before changing a public contract.

**Example.** A request over quota must return 429 without calling Google. Check the counter window and upstream call count using a controlled clock. Never consume real quota to reproduce it.
