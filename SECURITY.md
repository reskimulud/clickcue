# Security Policy

## Supported versions

ClickCue is under active development. Security fixes are applied to the latest `main` branch and the latest released version. Older commits and forks are not supported.

| Version | Supported |
| --- | --- |
| `main` / latest release | Yes |
| Older releases | No |

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Report privately to **reski.mulud@gmail.com** with:

- A description of the issue and its impact.
- Steps to reproduce (proof of concept, request/response, or screenshots).
- Affected component (`apps/web`, `apps/api`, deployment config) and, if possible, the affected commit or URL.
- Any suggested fix or mitigation.

You can expect an acknowledgement within a few days. We will investigate, keep you updated on progress, and credit you in the fix or release notes unless you prefer to remain anonymous.

Please do not include real Google TTS API keys, Upstash tokens, `.env` files, or personal audio in reports.

## Scope

In scope:

- Exposure or leakage of server-side secrets (`GOOGLE_TTS_API_KEY`, Upstash tokens) through the app, logs, or repository.
- Bypassing API validation, per-IP rate limiting, or the daily TTS character budget on a deployed API.
- Cross-site scripting, injection, or other client-side vulnerabilities in the web app.
- Vulnerabilities in our dependencies that affect ClickCue's runtime.

Out of scope:

- Issues in third-party services (Google Cloud TTS, Upstash, Vercel) themselves — report those to the respective vendor.
- Misconfiguration of your own deployment (for example, an unrestricted personal API key or a public `.env` file on your server).
- Missing hardening headers or best-practice suggestions without a concrete exploit.
- Denial of service through excessive traffic that does not bypass rate limits.

## Security model notes

- Projects, reference audio, and TTS audio cache live in the user's browser (IndexedDB); the API does not store them.
- `GOOGLE_TTS_API_KEY` is server-only and must never be prefixed with `NEXT_PUBLIC_` or exposed to the client. Restrict the key to the Cloud Text-to-Speech API and set quotas + billing alerts.
- Production serverless deployments should configure Upstash Redis so rate limits and the daily budget are shared across instances.
- Reference audio is never uploaded to the API.

## Safe harbor

We support good-faith security research that follows this policy: do not access other users' data, do not disrupt the hosted demo, and give us reasonable time to fix the issue before public disclosure.
