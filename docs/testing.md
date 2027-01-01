# Testing ClickCue

Use Node.js 26 and run commands from the repository root. For the closest match to CI, use Node.js 26.15.1 on Ubuntu 24.04. These tests work without Google API keys, Redis, an API server or personal audio files.

## First run

```sh
npm ci
npm run check
npm run test:coverage
npm run build
npx playwright install --with-deps --no-shell chromium firefox webkit
npm run test:e2e
```

The browser install downloads the versions pinned by Playwright and may require system package permissions. Repeat it when Playwright changes. Playwright starts and stops Next.js on `127.0.0.1:3177`. Keep that port free and rebuild after changing application code so the tests exercise the current production bundle.

On Linux, install `fonts-dejavu-core` for the arrow symbols missing from the bundled Inter subset. Firefox also needs a working audio output for the count-in test. On a headless Ubuntu runner, CI installs `pulseaudio` and starts it with `pulseaudio --start --exit-idle-time=-1`. The visual suite uses full Chromium in headless mode.

## Local dev smoke test

Run `npm run dev` with no settings. Check Studio at http://localhost:3000/studio and the API at http://localhost:3001/health. Account controls stay hidden. Follow [local setup](local-development.md) with a disposable database and restart. Confirm migrations apply on first launch and a second launch preserves data. Request `/account/get-session` as soon as port 3000 opens. The first response must be HTTP 200 with JSON `null` when signed out, including when the OS resolves localhost to IPv6 first. Check that failed migrations stop startup.

For HTTPS, run `npm run dev:https` with the same env file. Trust the local Caddy CA once. Check Studio on 3443 and API health on 3444 without certificate warnings. Press Ctrl+C and verify ports 2019, 3000, 3001, 3443 and 3444 are free.

## Account database checks

Use a disposable PostgreSQL 17 database with the public schema. Run the following from the root with its direct URL exported as `DATABASE_URL`. The database test writes synthetic data. Never use a production URL.

```sh
npm run db:generate -w @clickcue/api
npm run db:migrate -w @clickcue/api
npm run db:migrate -w @clickcue/api
npm run db:check -w @clickcue/api
TEST_DATABASE_URL="$DATABASE_URL" npm run test:database -w @clickcue/api
```

CI starts `npm run dev` against empty PostgreSQL in `verify`, checks the account proxy, then runs the second deploy and schema comparison. Confirm the second deploy has no pending migrations, the database matches the schema, and Better Auth can persist a test session and roll back a failed transaction. The [Fastify tests](../apps/api/tests/handlers.integration.ts) use mocked Google and two API instances against the same database. They cover fixed expiry, cleanup, revocation, account deletion, stored fields, project isolation, concurrent creation and throttling. The [version tests](../apps/api/tests/revisions.integration.ts) start two API instances and apply a temporary failing constraint. The [storage tests](../apps/api/tests/storage.integration.ts) fill the 32 MiB account quota with synthetic data and run scheduled cleanup during a save. The [link tests](../apps/api/tests/shares.integration.ts) race two API instances for the last slot, check access to individual clips, exercise both rate limits and verify scheduled cleanup without a save. Run these suites only on a disposable database with DDL permission. The cleanup test deletes expired rows. Regular unit tests cover disabled, partial and preview configuration without a database. Rehearse [rollback](cloud/accounts.md#database-deployment) on disposable data.

[MCP integration tests](../apps/api/tests/mcp.integration.ts) use the official client with two NestJS instances and a controlled metadata transport. The disposable database stores encrypted signing keys, so the test replicas share a fixture secret. Test both protocol revisions, disconnect, sign-out, re-consent, deletion, expiry and simultaneous requests across replicas. The [OpenCode integration test](../apps/api/tests/loopback.integration.ts) exercises a native callback with a dynamic port, signed consent, denial and PKCE exchange against a fixture metadata document. Use [local discovery](local-development.md#optional-mcp-discovery) to verify the proxy separately.

[Draft tests](../apps/api/tests/drafts.integration.ts) check the fields visible to each assistant, owner access, atomic validation and seven-day expiry. [Race tests](../apps/api/tests/draftRaces.integration.ts) pause real Prisma queries in one pool while another answers or saves. Verify that a late retry returns `answered` and leaves only the replacement draft. The final-write test observes the lock wait in PostgreSQL through `pg_stat_activity`.

With optional account settings absent run `npm run build` and `npm run test:e2e -- --project=chromium offline.spec.ts` to verify static offline Studio.

### Release rehearsal

[Release API tests](../apps/api/tests/release.integration.ts) toggle permissions and services in rollback order, delete a populated account and rerun cleanup. CI temporarily moves the prototype outside the checkout for the production build, then restores it for its own test suite. The CI `verify` job runs [the backup drill](../apps/api/tests/restore.sh) inside its disposable PostgreSQL 17 container. The drill creates synthetic data in separate databases, validates the retained clip, replays post-backup deletions and checks failure alerts using a fake curl command. Never run this fixture against a hosted database.

[Rollback browser tests](../apps/web/e2e/release.spec.ts) run in both production builds. They open a format-1 file, play and export offline, then check that restoring an account leaves a local-only song private. Use the [release checklist](cloud/release.md) to record staging evidence separately.

## Fast checks

`npm run check` runs the following checks in order. Run an individual command to investigate a failure.

| Command                   | What it checks                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------- |
| `npm run lint`            | ESLint, Next.js Core Web Vitals, React Hooks, TypeScript and unhandled promises in application code |
| `npm run format:check`    | Prettier for JS, TS, TSX and CSS                                                                    |
| `npm run typecheck`       | Next.js route types and every workspace, including tests                                            |
| `npm run check:structure` | File size limits, plus links and headings in Markdown files                                         |
| `npm test`                | Node unit tests for web, API and the cloud prototype                                                |
| `npm run test:quick`      | The same unit tests with one dot per pass and full details for each failure                         |
| `npm run audit:ci`        | High and critical production dependency advisories                                                  |

Use `npm run lint:fix` or `npm run format` to apply automated fixes, then review the diff. ESLint fails on any error or warning. The root TypeScript dependency supports the lint parser. Each workspace uses its own compiler for type checking and builds.

Type checking and builds can rewrite `apps/web/next-env.d.ts`. Leave that change out of your commit.

Run `npm run test:coverage` separately to check the same minimum as CI. Node measures line coverage independently for `apps/api/src`, `apps/prototype/src` and `apps/web/src/lib`, including unloaded files. Each workspace must reach **80%**. The web figure covers library code only. Playwright checks React components and browser behavior separately. API tests use Fastify injection and mocked outbound calls, so they need no live server or credentials.

### Run less while working

Run one unit test file from its workspace. Add `--test-name-pattern="<text>"` to select a single test.

```sh
cd apps/web
node --import tsx --test tests/mcue.test.ts
```

Use `npm run test:quick` from the root for every unit test with short output. Run the full checks before opening a pull request.

## File size guidelines

The [structure check](../scripts/check-structure.mjs) fails on files over these line counts in `src`, `tests` and `e2e`. It includes content and translation catalogs and skips TypeScript declarations. Look for a cohesive responsibility such as playback state, timeline controls or a section of the UI before splitting a file.

| File                                        | Lines |
| ------------------------------------------- | ----: |
| Pages, layouts and other TypeScript modules |   250 |
| TSX components                              |   300 |
| CSS                                         |   350 |
| API services and the audio engine           |   400 |
| Test and spec files                         |   450 |

The [guidance check](../scripts/check-guidance.mjs) limits `AGENTS.md` to 5,000 bytes and each `SKILL.md` to 3,000 bytes. Shorten or move text instead of raising a limit.

## Browser suites

| Command                                                 | Scope                                                          |
| ------------------------------------------------------- | -------------------------------------------------------------- |
| `npm run test:e2e`                                      | Chromium, mobile Chromium and Firefox/WebKit smoke tests       |
| `npm run test:e2e -- --project=chromium editor.spec.ts` | Editor flows on one browser                                    |
| `npm run test:visual`                                   | Chromium layout checks and screenshot comparisons              |
| `npm run test:a11y`                                     | axe scans on desktop and mobile Chromium                       |
| `FULL_BROWSER_SUITE=1 npm run test:e2e`                 | Extended Firefox and WebKit flows plus mobile WebKit emulation |

The [CI workflow](../.github/workflows/ci.yml) runs the default browser suite only when a PR into `development` opens, reopens or receives new commits. Use `FULL_BROWSER_SUITE=1` locally for the extended matrix.

| Event                                               | GitHub Actions jobs                                                                                                              |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| PR into `development`                               | `verify` and `browser`                                                                                                           |
| Push to `development` after merge                   | `verify`, then [staging](cloud/release.md#private-staging) with environment approval                                             |
| PR into `main`                                      | One verification job named `verify (development to main)`, which fails unless the head is this repository's `development` branch |
| Merged upstream `development` PR into `main` | [Production](cloud/release.md#production-deployment) waits for successful CI on the merge SHA, then checks the schema and deploys the API and web app |
| Push to `main`, other PRs, scheduled or manual runs | `verify` only                                                                                                                    |

The branch rulesets require the matching GitHub Actions checks and Vercel checks. After changing a PR's target, reopen the PR or push a commit to trigger checks for the new base. Run `node --test scripts/deploy.test.mjs` for mocked deployment checks.

Offline recovery and visual comparisons run only on Chromium. If you already have Chromium installed, you can set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` for local diagnostics. Use the pinned browser when reviewing visual changes.

The [fixtures](../apps/web/e2e/fixtures.ts) use the bundled Sound Check project and short WAV pulses. Tests stub TTS, YouTube and external font requests. Unexpected TTS calls and uncaught page errors fail the test. The offline scenario enables the service worker and checks an IndexedDB autosave before reloading without network access.

Playback tests inspect the running Web Audio graph. For audio changes, also listen on a real device to check timing, latency and output routing. For accessibility changes, check keyboard focus, zoom and screen reader behavior alongside axe results. Mobile emulation cannot verify physical touch or audio hardware.

## Feature checks

Run the checks for the feature you changed.

### Studio accounts

Run the regular browser suite with `ACCOUNT_API_ORIGIN` absent. [The account spec](../apps/web/e2e/accounts.spec.ts) checks that Studio shows no account button and sends no account requests. Then build and run a second time with the same dummy HTTPS origin in both commands. Playwright intercepts account and Google traffic. No credentials or running API are needed.

```sh
ACCOUNT_API_ORIGIN=https://api.example.test STUDIO_SYNC=true STUDIO_SHARING=true STUDIO_MCP=true npm run build -w @clickcue/web
ACCOUNT_API_ORIGIN=https://api.example.test STUDIO_SYNC=true STUDIO_SHARING=true STUDIO_MCP=true npm run test:e2e -- --project=chromium --project=mobile accounts.spec.ts sync.spec.ts cloud-recovery.spec.ts sharing.spec.ts assistants.spec.ts drafts.spec.ts speech.spec.ts release.spec.ts
```

The [sync tests](../apps/web/e2e/sync.spec.ts) cover per-song consent, missing MP3s, offline edits, restarting with a different account, playback during an outage and deletion. The [recovery tests](../apps/web/e2e/cloud-recovery.spec.ts) use separate browser profiles with a shared mock API. Check all three conflict choices, restore cue audio with an empty cache, download a backup and reconnect a renamed file. The Playwright report includes English and Indonesian Library and recovery screenshots with synthetic data. Resize with a song selected and verify that Cancel returns focus to a visible row. Check the last action above mobile navigation, missing dates, duplicate titles, incompatible songs, owner changes and offline failures. The [sharing tests](../apps/web/e2e/sharing.spec.ts) check fixed previews, independent copies, storage delays, concurrent edits and revocation during download. They attach desktop and phone screenshots with demo content. Run [offline navigation](../apps/web/e2e/offline.spec.ts) against the default build with service workers enabled. The [queue tests](../apps/web/tests/songSync.test.ts) control time and delay saves and downloads.

The [draft review suite](../apps/web/e2e/drafts.spec.ts) opens the dialog only from a stopped editor. Inspect the attached `draft-review` screenshots and confirm focus returns after Escape. Exercise English and Indonesian, a replacement while reviewing, a second tab saving, offline acceptance, a reload and a conflict on reconnect. An unexpected speech request fails the test.

The [speech suite](../apps/web/e2e/speech.spec.ts) uses a demo MP3 and a simulated account server. Accept a draft, verify its clip hash on another browser profile and start the cue through Web Audio offline. For API coverage run `npm run test:database -w @clickcue/api` with the disposable PostgreSQL configuration above. Google and Redis calls in these tests are mocked.

The [assistant suite](../apps/web/e2e/assistants.spec.ts) uses a synthetic signed request and a stub provider. Verify that approval starts empty, optional permissions follow the API, a smaller selection replaces the previous grant and disconnect returns keyboard focus. The [PostgreSQL tests](../apps/api/tests/assistantConsent.integration.ts) use Better Auth to validate actual signed queries. Test the connect page offline in the default build.

The [navigation checks](../apps/web/e2e/navigation.accounts.spec.ts) also run with the `accounts.spec.ts` filter. To check the fallback menu, rebuild and rerun that filter with only `ACCOUNT_API_ORIGIN` set, then with `STUDIO_SYNC=true` as well. Leave both `STUDIO_MCP` and `STUDIO_SHARING` unset for those checks. Confirm Settings remains accessible and disabled services receive no requests.

Check English and Indonesian consent, focus return, cancellation, switching, revocation and deletion. Verify the last edit survives an immediate redirect, a failed save offers a portable backup, an outage leaves playback running and an offline reload retains the cue cache. CI attaches consent screenshots from the synthetic project in the account Playwright report. Rebuild without these variables before running the normal layout baselines. Verify real Google callbacks, backup retention and device permissions separately before release.

### Snap and rehearsal

Run `npm run test:e2e -- --project=chromium --project=mobile rehearsal.spec.ts` after building. Check the zoom extremes, manual timing, drag undo, paste, both languages, keyboard focus and touch. [The clock test](../apps/web/tests/loop.test.ts) compares 100 passes across a tempo and meter change. On a device, listen for duplicate attacks, reference drift or clicks at B. Stop, disable, clear, open a project and enter Live Mode during playback. Verify silence and confirm that Live count-in still works.

### Editor commands

After building, run `npm run test:e2e -- --project=chromium --project=mobile editor-commands.spec.ts`. Exercise all three menus, keyboard help, disabled actions, cancellation, touch edits, focus return and viewport bounds. Check the clipboard, history and Live Mode specs for conflicts. Verify shortcut labels and focus announcements manually on macOS and with screen readers. The Mac hint test simulates the platform in the browser.

### Cue selection and clipboard

After building, run `npm run test:e2e -- --project=chromium --project=mobile cue-clipboard.spec.ts`. Check selection, shortcuts, touch, single-step history, mixed meters, rejected placements, offline audio reuse and saved projects. The speech test uses a mock. On a touch device, verify that tapping cues in **Select cues** mode never drags them, **Done** preserves the count and the selected group plays at the new beats. Check both languages with a screen reader.

### Responsive Studio

After building, run `npm run test:e2e -- --project=chromium responsive-layout.spec.ts responsive-controls.spec.ts` and `npm run test:e2e -- --project=mobile`. The layout spec measures unobscured timeline width and height at every reference viewport and checks both sides of 720/721, 900/901 and 1,199/1,200. The controls spec covers Project and Add sheets, the closed/medium/expanded Inspector and Section Order, the non-modal Mixer and routing, promoted tablet rehearsal controls, Tools, the contextual selection bar and long reference lists. Check engine-specific drag, focus, audio and virtual-keyboard behavior on a physical phone or tablet; browser emulation cannot prove touch or audio hardware behavior. Review changed `editor-*`, `arrangement-*`, `tracks-toast-*` and `live-*` baselines at 768 and 390 pixels; desktop 1440 baselines should remain unchanged.

### Project history

Run `npm run test:e2e -- --project=chromium --project=mobile history.spec.ts` after building. Check a mixed-tempo section deletion and round trip, one-step drags, cancellation, native text undo, delayed speech responses, reference reconnection and autosave after undo. The unit tests in `projectHistory.test.ts` check both history limits with synthetic songs. On physical devices, verify touch target reachability and screen reader announcements of disabled controls in both languages.

### Cloud prototype

Run `npm test -w @clickcue/prototype` for the account, sync, sharing and assistant rules. After `npm run build`, run `npm run test:e2e -w @clickcue/prototype` to load the production Studio beside the cloud service, the shared page and the assistant pages on `127.0.0.1:3178`. Keep ports 3177 and 3178 free and do not run it together with the main browser suite. The tests use an in-memory database and stand-ins for Google and an AI assistant, so they need no credentials. They run on desktop Chromium only.

### Benchmark and Live Mode

Run `npm run benchmark:audio` after a production build for the optional [multitrack playback benchmark](audio-performance-audit.md). It uses Chromium, generated local WAVs and a disposable browser profile. Start with `npm run benchmark:audio -- -g "stereo-1$"` on a constrained device. The fixture budget covers one decoded PCM set. Allow extra memory for file reads and browser overhead. The benchmark runs separately from CI.

After building, run `npm run test:e2e -- --project=chromium --project=mobile midi.spec.ts` for simulated input, permission, transport, recovery and accessibility checks. Follow the [physical MIDI test](midi-controller.md#physical-controller-smoke-test) separately.

Follow the [Live Mode checklist](live-preflight.md) for silent checks, sound tests, offline preparation and recovery. The offline tests also exercise a missing stylesheet and missing IndexedDB clips. Use only disposable profiles for these tests.

## Reviewing failures and screenshots

Open the local report with `npx playwright show-report apps/web/playwright-report`. CI keeps the HTML report and unit coverage for seven days. Failed browser checks include traces, screenshots and CI video when available. A test that only passes on retry fails CI.

The visual suite checks page overflow at widths of 320, 390, 768, 1024, 1280 and 1440 pixels. It compares eight viewport screenshots at 390, 768 and 1440 pixels against [the committed images](../apps/web/e2e/screenshots). Compare the expected, actual and diff images before changing a baseline. Check the browser version, fonts and operating system when text shifts unexpectedly.

For an intentional layout change, regenerate the affected images in a matching environment and review each changed PNG before committing it.

```sh
npm run test:e2e -- --project=chromium --grep "layout at 390" --update-snapshots=changed
npm run test:visual
```

Use `--update-snapshots=missing` for new screenshots. CI never updates the committed images.
