<p align="center">
  <img src="docs/assets/banner.svg" alt="ClickCue — click tracks and voice cues for in-ear monitoring" width="100%">
</p>

<p align="center">
  <a href="https://github.com/reskimulud/clickcue/actions/workflows/ci.yml"><img src="https://github.com/reskimulud/clickcue/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/Next.js-16.5-000?logo=nextdotjs" alt="Next.js 16.5">
  <img src="https://img.shields.io/badge/NestJS-12.7-e0234e?logo=nestjs" alt="NestJS 12.7">
  <img src="https://img.shields.io/badge/TypeScript-7.1-3178c6?logo=typescript&logoColor=white" alt="TypeScript 7.1">
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg" alt="PRs welcome"></a>
</p>

<p align="center">
  <strong>Click tracks and voice cues for in-ear monitoring musicians.</strong><br>
  Build sections and tempo, write cues, generate voice with Google TTS, and perform with a locked click — right in the browser.
</p>

<p align="center">
  <a href="https://clickcue-umber.vercel.app/"><strong>Try the live demo »</strong></a>
</p>

---

## What is ClickCue?

ClickCue is a browser-based studio for musicians who perform with in-ear monitors. You arrange song sections (BPM, time signature, bars), place spoken cues on the timeline, render those cues with Google Text-to-Speech, and play everything back with a local backing track.

- **No account required** — projects are stored on your device (IndexedDB) and work offline as a PWA.
- **Shareable `.mcue` files** — a ZIP project containing `project.json` plus rendered cue audio.
- **Your backing track stays local** — reference audio is never uploaded; only its fingerprint is stored.
- **English and Indonesian UI** — follows the device language or the toggle in the top bar.

Try the [24-second Sound Check demo](https://clickcue-umber.vercel.app/) before opening Studio. Press **Play demo** and toggle the speakers to hear the click, spoken cues and drums separately. The demo loads its own sample files on demand and leaves your Studio project untouched.

[Follow the ClickCue tutorial](https://clickcue-umber.vercel.app/tutorial) in English or Bahasa Indonesia. Each lesson includes Studio screenshots, and selected lessons feature video walkthroughs narrated in English.

## Screenshots

| Landing page | Studio |
| --- | --- |
| ![ClickCue landing page](docs/assets/screenshot-landing.png) | ![ClickCue Studio editor with three reference audio tracks](docs/assets/screenshot-studio.png) |

## Features

- **Precise click track** — per-section BPM, time signature, bar count, and subdivisions; tempo stays locked in every section.
- **Voice cues from text** — write a cue, generate its voice with Google TTS, and cache the audio locally.
- **Timeline editor** — click the ruler to move the playhead, drag cue blocks and each reference waveform, reorder or duplicate sections, and use the contextual inspector.
- **Multiple backing tracks (reference lanes)** — add more than one local audio file with **+ Add reference**. Each track has its own lane, waveform, offset, volume, and session mute; files are never uploaded, are deduplicated and matched by SHA-256, and only their fingerprints are stored in `.mcue`. A horizontal divider separates the cue lane from the reference area, and only the reference lane list scrolls vertically while the ruler, click, cue, group header, add button, and timeline scroll stay aligned.
- **Live Mode** — keyboard-driven performance: `Space` start/stop, `←`/`→` jump sections (with count-in), `Esc` stop.
- **Shareable `.mcue` project file** — a single ZIP with the arrangement and rendered cue audio.
- **Offline PWA** — choose **Prepare offline** in Live Mode, then rehearse a reload without a network connection.
- **Bilingual** — English and Indonesian.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser / installed PWA"]
    UI["Next.js 16 UI<br/>Landing + /studio"]
    Audio["Web Audio engine<br/>click · cue · references"]
    IDB[("IndexedDB<br/>kv · tts · handles")]
    MCUE[".mcue file<br/>project.json + audio/*.mp3"]
    UI --> Audio
    UI <--> IDB
    Audio --> IDB
    UI <--> MCUE
  end

  subgraph Vercel["Vercel"]
    Web["apps/web<br/>Next.js 16"]
    API["apps/api<br/>NestJS 12 + Fastify 5"]
    Guard["Validation · per-IP rate limit<br/>daily character budget"]
    Web -. "serves UI" .-> UI
    API --> Guard
    Guard --> Store[("Upstash Redis REST<br/>in-memory fallback in local dev")]
  end

  UI -- "POST /tts { text, languageCode, voice, speakingRate }" --> API
  API -- "{ audioBase64, mimeType }" --> UI
  API -- "text:synthesize" --> TTS["Google Cloud<br/>Text-to-Speech API"]
```

The browser owns editing, playback, the TTS cache, and `.mcue` files. The NestJS API validates voice requests and enforces usage limits. It also owns the optional PostgreSQL schema. Account controls and requests stay off by default. Only songs explicitly enabled for sync can upload when their owner signs in.

## How it works

```mermaid
sequenceDiagram
    actor User
    participant Studio as Studio (browser)
    participant API as NestJS API
    participant Redis as Upstash Redis
    participant Google as Google TTS

    User->>Studio: Write cue text and press Generate
    Studio->>API: POST /tts { text, languageCode, voice, speakingRate }
    API->>API: validateTtsInput()
    API->>Redis: INCR rate-limit key (TTL)
    API->>Redis: INCRBY daily characters key (TTL)
    API->>Google: POST /v1/text:synthesize?key=...
    Google-->>API: audioContent (base64 MP3)
    API-->>Studio: 200 { audioBase64, mimeType }
    Studio->>Studio: Cache audio in IndexedDB, measure duration
```

```mermaid
flowchart TD
    A["Open /studio"] --> B["Add sections<br/>name · BPM · time signature · bars"]
    B --> C["Place cues on the timeline"]
    C --> D["Generate a cue or Render all cues"]
    D --> E["Optional: add one or more local reference tracks"]
    E --> F{"Play or perform"}
    F -->|"Editor"| G["Play click + cue + references"]
    F -->|"Live Mode"| H["Space play/stop · arrows jump sections · Esc stop"]
    F -->|"Share"| I["Save .mcue ZIP"]
```

## Usage flow

1. Open `/studio`. The project bar holds the song title, new/open/save actions, and song info. The arrangement timeline is on the right and the contextual inspector on the left.
2. Add sections and set BPM, time signature, and bars. Click the ruler to move the playhead and select a section; drag cue blocks and each reference waveform directly on the timeline. Cue block width follows rendered audio duration (falling back to text width when not rendered); durations are cached in memory only.
3. Click **+ Cue at playhead**, enter the text, then press **Generate** or **Render all cues**. When a section is selected, the inspector also shows a collapsible section list: drag the handle to reorder sections, or use the copy button to append a `Copy of <name>` duplicate with its cues at the end.
4. Click **+ Add reference** (below the reference tracks) to add local audio files. Each file gets its own lane and track head. A file that is already added is selected instead of duplicated (deduped by SHA-256); files are never uploaded and `.mcue` stores only their fingerprints. Scroll vertically over a reference track head or waveform to move both lists together (up to three rows visible). The add button stays below the list. Scroll horizontally over a waveform to move the whole timeline.
5. Each reference track has its own offset (seconds, positive = starts later) and volume 0–150%; both are saved in the project. Its waveform is computed in memory only. Click a reference waveform or lane to edit that track in the inspector.
6. Every lane (Click, Cue, and each Reference) has volume 0–150% (saved) and mute/unmute (session-only). Per-lane dB meters (post-fader) and a master meter are RMS dBFS −60…0, not LUFS.
7. **Play** plays click + cue + all connected references from the playhead without count-in. **Save .mcue** exports a ZIP containing `project.json` + `audio/*.mp3`.
8. **Live Mode**: `Space` starts/stops, `←`/`→` jump sections (restarts that section with count-in), `Esc` stops; the same reference offsets and mix are used, and missing reference files are flagged before starting.

For hands-free control, use **Connect MIDI** in Live Mode, select an input and choose **Learn** beside a transport action. See the [footswitch setup and compatibility matrix](docs/midi-controller.md).

Choose **Routing** above the mixer or in Live Mode’s preflight panel. Keep **Stereo** for normal playback. For a split feed, send Click and Cue to **L · Left** and each backing track to **R · Right**. These settings last for the open project in this session. **Reset routing** restores stereo without changing mute or volume.

Before a performance, open **Preflight check** in Live Mode. Choose **Check audio** to test decoding silently. Lower your monitor volume before **Sound check** and listen for left, right and both channels. **Prepare offline** checks the Studio files, autosave and stored cue audio. See the [preflight and recovery guide](docs/live-preflight.md) for local diagnostics, screen wake lock and offline rehearsal.

If audio is interrupted, use **Try again** when ready. The editor keeps the last reported playhead position. Live Mode restarts the last reported section with your count-in setting. If a rendered cue or connected reference fails to decode, check the indicated cue position or reference track. **Play click only** skips voice and references for this run, including Live Mode jumps. It requires an audible click mix. Stop and play again to restore normal playback. See the [timing audit and device checks](docs/audio-timing-audit.md).

Stereo output to an audio interface → mixer/IEM. Not for Bluetooth or phone speakers.

### Find Editor actions

Press **?** outside a text field or choose the keyboard button beside Redo. The guide shows shortcuts for your platform and lists Live Mode controls separately.

Use **⋯** in the timeline toolbar, cue selection bar or section inspector. On touch, select a cue or section first. On desktop, right-click a cue, section name or empty timeline area. Right-clicking keeps the playhead in place. A selected cue keeps its group. A different cue becomes the only selection.

Use Tab to focus a cue, section name or **⋯** button, then press Shift+F10 or the Menu key. Use ↑/↓, Home or End to navigate, Enter or Space to choose, Escape to return, or Tab to move on. The section menu offers **Move up** and **Move down** as alternatives to dragging.

### Snap and rehearse

Choose **Beat** (default), **½ beat** or **Off** beside Play. The grid follows the current section’s BPM and beat unit. Off uses full cue precision (1/960 beat). The grid applies to ruler clicks, cue additions, drags and the first cue of a paste. Switching grids leaves existing positions alone. Enter a **Tick** from 0 to 959 in the Inspector for finer timing. Waveforms keep their separate **Snap to beat grid** and manual reference offsets.

Loop starts off. Choose **Loop this section** from a section menu or open **Loop** to set A and B in seconds. **Use playhead** copies the current position. Apply a range of at least one musical beat. **Play** starts at A without a count-in and repeats up to B. A cue at B belongs to the next passage. Audio tails stop at B.

**Stop** keeps the range and loop setting. Disable looping for normal playback or clear the range to remove it. Live Mode disables looping and keeps its own count-in. New and Open reset the range and grid. These controls stay out of project history and saved files.

### Reuse cues in another section

Click a cue, then Shift-click another to select the range in timeline order. Ctrl-click (Cmd-click on Mac) toggles individual cues. With focus in the cue lane or cue controls, Ctrl/Cmd+A selects all cues. On touch, choose **Select cues**, tap the blocks you want, then choose **Done**. Click **×**, click an empty spot in the lane or press Escape to clear the selection.

Choose **Copy** or **Cut**, click the destination on the ruler, then choose **Paste**. The first cue follows Snap at the playhead. The others keep their spacing in beats across tempo and meter changes. **Duplicate** starts one beat after the last selected cue. Cues can share a beat. If the group would extend to or past the song end, choose an earlier destination or add bars and try again.

Use Ctrl/Cmd+C, X, V or D to copy, cut, paste or duplicate. Delete and Backspace remove selected cues. Each group edit takes one undo step. Copies reuse available voice audio without requesting speech. The clipboard stays in this project through Live Mode and clears on reload, New or successful Open.

### Undo and redo in the Editor

Use **Undo** and **Redo** beside the song title. Press Ctrl+Z to undo and Ctrl+Shift+Z or Ctrl+Y to redo. On Mac, use Cmd+Z and Cmd+Shift+Z. Text fields keep the browser's own editing shortcuts. Leave the field or use the buttons to undo a project edit.

A single drag, section reorder or section deletion with its cues takes one step. A new edit clears redo. Undo and redo stop playback and cue previews. Restoring a removed reference brings back its settings and may require **Connect file**. Restoring a cue never requests speech.

The open project keeps up to 100 steps within an estimated 8 MiB history budget. Switching to Live Mode keeps the history. Reloading, starting a new project or successfully opening a file clears it. Autosave and **Save .mcue** keep the current arrangement only.

## Tech stack

| Layer | Technology |
| --- | --- |
| Web app | Next.js 16.5.3 (App Router, Turbopack), React 19.3.1, TypeScript 7.1.2, Web Audio API, IndexedDB, service worker PWA |
| API | NestJS 12.7.6, Fastify 5.12.10, TypeScript 7.1.2 (ESM) |
| Voice | Google Cloud Text-to-Speech API (REST) |
| Rate limit & budget | Upstash Redis REST (no SDK; in-memory fallback for local dev) |
| Hosting | Vercel (web + API as a Function) or Docker Compose + Caddy on a VPS |

All packages are pinned exactly and `package-lock.json` is committed. Verified versions at scaffold time: Node 26.15.1 LTS, Next 16.5.3, React 19.3.1, TypeScript 7.1.2, NestJS 12.7.6, Fastify 5.12.10. Build and tests have also been run on Node 25.2.1.

## Repository layout

```text
apps/
  web/   Next.js app: landing page, /studio, /tutorial, PWA, Web Audio engine, .mcue, IndexedDB
  api/   NestJS + Fastify, Google TTS proxy and optional Prisma account storage
  prototype/   Tested experiments for cloud proposals, never deployed
docs/
  cloud/    Design decisions for optional cloud services
  assets/   Logo, banner, screenshots
.github/    CI workflow, issue and PR templates
```

See the [source tree and feature boundaries](docs/architecture.md) and the [testing guide](docs/testing.md).

## Getting started

### Prerequisites

- Node.js 26 and npm
- Optional [Caddy 2](https://caddyserver.com/download) for local HTTPS
- Optional Google Cloud Text-to-Speech key for voice generation
- Optional PostgreSQL 17 and Google OAuth client for Studio accounts

### Run locally

```bash
git clone https://github.com/reskimulud/clickcue.git
cd clickcue
npm ci
npm run dev
```

Open [Studio](http://localhost:3000/studio) or check [API health](http://localhost:3001/health). No additional setup is needed for the editor. Press Ctrl+C to stop both services.

For accounts, create a local PostgreSQL database and set the four values in [local development](docs/local-development.md). **`npm run dev`** applies pending Prisma migrations automatically and enables the account proxy when configured. Use **`npm run dev:https`** for optional Caddy HTTPS with the same env file.

### Environment variables

- **Root `.env`** (from [`.env.example`](.env.example)) — Docker Compose configuration. Local dev supplies the site and API URLs automatically.
- **`apps/api/.env`** (from [`apps/api/.env.example`](apps/api/.env.example)) — API-only variables. The API loads it with `dotenv/config` when run from `apps/api`; Docker and Vercel inject env directly.

| Variable | File | Default | Purpose |
| --- | --- | --- | --- |
| `ACCOUNT_API_ORIGIN` | Web build, root `.env` for Compose | — | Trusted HTTPS API origin. Enables the Studio Account page and same-origin `/account` proxy on trusted deployments. Rebuild after changes. |
| `STAGING_API_BYPASS` | Web server, protected `development` Preview only | — | API automation secret for [private staging](docs/cloud/release.md#private-staging). Never expose it to the browser. |
| `SHARING_ENABLED` | API only | `false` | Enables [fixed-version links](docs/local-development.md#optional-snapshot-links) in the API and local Studio. Creating a link also requires sync. Keep off in production. |
| `MCP_ENABLED` | API only | `false` | Enables [MCP discovery, consent and scoped song reads](docs/local-development.md#optional-mcp-discovery) with accounts and sync in local development. Keep off in production. |
| `MCP_DRAFTS_ENABLED`, `MCP_SPEECH_ENABLED` | API only | `false` | Drafts enable proposals for consenting connections. Speech also requires a separate grant and a configured Google voice key. |
| `MCP_SPEECH_RATE_LIMIT` | API only | `6` | Batches needing new speech per account per minute. Each connection can use 5,000 characters. |
| `STUDIO_SYNC`, `STUDIO_SHARING`, `STUDIO_MCP` | Web build | `false` | For isolated tests, enable sync and assistant controls with `ACCOUNT_API_ORIGIN`. The dev launcher sets these from API switches. |
| `SYNC_ENABLED` | API only | `false` | Enables [local Studio sync](docs/local-development.md#optional-song-sync) through the dev launcher and the [owner-only project API](docs/cloud/sync.md#project-api) for isolated testing with a [32 MiB account limit](docs/cloud/sync.md#limits-and-cost). Keep off in production. |
| `ACCOUNT_ORIGIN` | API only | — | Single HTTPS Studio origin for deployment. The dev launcher selects the local origin. |
| `CRON_SECRET` | API only | — | Independent random bearer secret of at least 32 characters for daily session, history, link, draft and unused clip cleanup. Monitor the job for HTTP 204. |
| `DATABASE_URL` | API only | — | PostgreSQL runtime URL with host and database. Require certificate verification for remote connections. |
| `AUTH_SECRET` | API only | — | Independent random signing secret, at least 32 characters. |
| `GOOGLE_OAUTH_CLIENT_ID` | API only | — | Google web OAuth client for this environment. |
| `GOOGLE_OAUTH_CLIENT_SECRET` | API only | — | Matching OAuth secret, separate from the voice key. |
| `GOOGLE_TTS_API_KEY` | `apps/api/.env` | — | Server-only Google Cloud TTS API key. Without it `POST /tts` returns 503. |
| `WEB_ORIGIN` | `apps/api/.env` | `http://localhost:3000` | Comma-separated allowed web origins. The combined dev commands set the matching Studio origin. |
| `TTS_RATE_LIMIT` | `apps/api/.env` | `30` | Requests per IP per rate window. |
| `TTS_RATE_WINDOW_SECONDS` | `apps/api/.env` | `600` | Rate-limit window length in seconds. |
| `TTS_DAILY_CHAR_LIMIT` | `apps/api/.env` | `200000` | Daily character budget across Studio and assistants, reset at UTC midnight. Use shared Upstash counters across API replicas. |
| `UPSTASH_REDIS_REST_URL` | `apps/api/.env` | — | Upstash Redis REST endpoint for shared counter state. |
| `UPSTASH_REDIS_REST_TOKEN` | `apps/api/.env` | — | Upstash Redis REST token. |
| `PORT` | API runtime | `3001` | API listen port (set by Docker Compose/Vercel; not in `.env.example`). |
| `NEXT_PUBLIC_API_URL` | root `.env` | `http://localhost:3001` (web fallback) | Public API URL baked into the web build (Docker build arg). The dev launcher selects HTTP port 3001 or HTTPS port 3444. |
| `NEXT_PUBLIC_SITE_URL` | Web build, `apps/web/.env.local` or root `.env` for Compose | `http://localhost:3000` (Next.js) | Public web origin for canonical links, social previews and the production host allowed to use cloud features. Preview builds only allow local hosts and the protected staging origin. Compose uses `https://${DOMAIN}` when this is empty. |
| `DOMAIN` | root `.env` | — | Public web domain for Caddy/Docker Compose. |
| `API_DOMAIN` | root `.env` | — | Public API domain for Caddy/Docker Compose. |

Without Upstash, voice rate limits and the daily budget live in memory per process — fine for local development, but serverless production requires Upstash so limits are shared across instances.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start web and API on localhost and migrate the configured local database |
| `npm run dev:https` | Start both apps and Caddy with local HTTPS |
| `npm run dev:http` | Alias for `npm run dev` |
| `npm run dev:web` | Run the Next.js dev server |
| `npm run dev:api` | Run the NestJS API in watch mode |
| `npm run build` | Build API (`tsc`) and web (`next build`) |
| `npm test` | Unit tests for web (timeline, `.mcue`, TTS cache keys) and API (validation, budget) |
| `npm run audit:ci` | `npm audit --omit=dev --audit-level=high` (CI gate) |
| `npm run check` | Lint, formatting, types, file sizes, unit tests and production dependency audit |
| `npm run test:coverage` | Line coverage for web libraries and API (80% minimum each) |
| `npm run test:e2e` | Playwright flows, screenshots and accessibility scans against a production build |
| `npm run benchmark:audio` | [Multitrack playback benchmark](docs/audio-performance-audit.md) with synthetic local WAVs after a production build |

See the [testing guide](docs/testing.md) for browser installation, focused checks and screenshot review.

## TTS setup (Google Cloud)

1. Create a Google Cloud project with billing enabled and enable the **Cloud Text-to-Speech API** on it.
2. Create an API key in that same project. Keep it server-side and set it as `GOOGLE_TTS_API_KEY` in `apps/api/.env`.
3. Restrict the key safely:
   - **Application restrictions**: `None` — ClickCue calls Google from the API server, not from a browser, so HTTP referrer/domain restrictions will block requests with 403. IP restrictions are awkward on Vercel because egress IPs are not static.
   - **API restrictions**: restrict the key to **Cloud Text-to-Speech API** only.
   - Set a **quota limit** (characters/day) in the API quota settings and a **billing budget alert** as a backstop.
4. Optional: restrict `WEB_ORIGIN`, and tune `TTS_DAILY_CHAR_LIMIT`, `TTS_RATE_LIMIT`, and `TTS_RATE_WINDOW_SECONDS` in `apps/api/.env`.
5. Use separate keys for local development and production; rotate a key immediately if it leaks.

The default voice uses Google's `id-ID` selection (WaveNet/Standard count toward the monthly free tier). A voice can be set per cue, e.g. `id-ID-Wavenet-A`.

Rate limit and daily budget counters use Upstash Redis REST:

```env
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...
```

API logs include a `[Bootstrap]` warning when `GOOGLE_TTS_API_KEY` is missing, per-request `[TtsController]` lines, and `[TtsService]` status/detail on failure so 400/429/502/503 can be diagnosed from the terminal.

## `.mcue` format

- ZIP with no extra compression (MP3 is already compressed).
- `project.json`: `format`, `id`, `updatedAt`, `song` (title, sections, cues, `references[]`, `clickGain`, `cueGain`), `audio` (cache key → mimeType). Each reference entry is `{ name, size, sha256, gain, offset }`; up to 32 unique references (deduped by SHA-256) are kept. All gains are clamped to 0–1.5 and reference offsets to ±3600 seconds; legacy projects without gain/offset fields use defaults 1 (click/cue) / 0.7 (reference gain) and 0 offset. Legacy single-reference projects (`reference` + `referenceGain` + `referenceOffset`) are migrated into `references[0]` on load. Mute state is not saved.
- Format 1 keeps whole beats unchanged. A cue at `{"bar":2,"beat":1}` can move half a beat later with `{"bar":2,"beat":1,"tick":480}`. Each beat has 960 ticks. Missing, zero, non-integer or out-of-range ticks mean the whole beat. No migration is needed. Older readers ignore ticks and drop them on save. Keep a copy before using an older version and reopen the original in a current version to recover exact timing.
- `audio/<cacheKey>.mp3`: TTS output referenced by cues.
- Reference audio is stored only as fingerprints and metadata (`name`, `size`, `sha256`, `gain`, `offset`). When a project is opened on another device, each missing reference is matched by SHA-256; Chrome/Edge can remember a `FileSystemFileHandle` per reference, Safari/iPad re-picks the file.
- Device TTS cache lives in IndexedDB (`tts`), project autosave in `kv`, reference handles in `handles` keyed by reference SHA-256.

## Internationalization

- UI messages live in the [feature catalogs](apps/web/src/content/i18n). English defines the keys. Indonesian messages use the same keys and placeholders.
- Bilingual lesson content lives in [tutorial chapters](apps/web/src/content/tutorial/chapters).
- [`useLocale`](apps/web/src/components/hooks/useLocale.ts) shares the language choice across the landing page, Studio and tutorial. The browser checks the saved `locale` preference first, then uses Indonesian for `id*` browser languages and English otherwise.
- If local storage is blocked, language and reading progress remain available during client navigation until reload.

## Deployment

### Link previews

Set `NEXT_PUBLIC_SITE_URL` to the public web origin before building for production. Next.js uses it for canonical links, Open Graph URLs and X card images, and the Studio allows cloud features only on that origin outside previews. If the value is empty or missing, Next.js falls back to `http://localhost:3000`, which external crawlers cannot reach. Rebuild after changing the value.

For local development, set `NEXT_PUBLIC_SITE_URL` in `apps/web/.env.local` to override the default. Docker Compose reads the root `.env` and passes `NEXT_PUBLIC_SITE_URL` or `https://${DOMAIN}` to the web build.

The 1200 × 630 images live in [apps/web/public/og](apps/web/public/og). Tutorial pages use JPEG exports of the video posters. Lessons without a video share a related poster, as defined in [social.ts](apps/web/src/content/tutorial/social.ts).

GitHub uses a separate [1280 × 640 social preview](docs/assets/github-social-preview.jpg). Upload it under **Settings → General → Social preview** in the repository.

### Optional account database

**Release status.** Keep optional cloud features disabled on public installations. Use the [release checklist](docs/cloud/release.md) for staging, per-feature decisions and rollback. Before enabling accounts, verify [scheduled cleanup, encrypted backups and deletion replay](docs/cloud/release.md#scheduled-operations) on the target infrastructure.

Only `apps/api` owns Prisma and PostgreSQL. Studio and voice requests still work without account settings. Keep sign-in off in production until privacy review and project sync are complete. For isolated testing use a separate database, signing secret and Google OAuth client per environment. Register `<web origin>/account/callback/google` with Google. For deployment, set `ACCOUNT_ORIGIN` on the API and `ACCOUNT_API_ORIGIN` at web build time. Both require HTTPS. [Local development](docs/local-development.md) supplies these automatically.

In a configured build, choose **Sign in** in Studio to review the privacy notice and consent before continuing to Google. Studio saves the latest edit and rendered cues locally first. If saving fails, download a `.mcue` backup and retry. Signing out or deleting the account leaves songs and audio on the device. Use separate browser profiles on a shared device. See the [account test guide](docs/testing.md#studio-accounts) to try the flow with synthetic data.

- **Local and Docker Compose** use [apps/api/.env](apps/api/.env.example) for API runtime settings. The API build generates Prisma Client without credentials. Keep credentials out of web configuration and build arguments. Schedule [daily cleanup](docs/cloud/accounts.md#account-endpoints-and-cleanup) on the API host.
- **Vercel** uses [private staging](docs/cloud/release.md#private-staging) on the `development` branch. PRs into `development` run browser tests. A push to `development` runs verification, migrates the isolated database and deploys the API before the web app. Other previews have no account credentials. A push to `main` triggers [production verification](docs/cloud/release.md#production-deployment). Deployment requires successful push CI and a merged PR from this repository’s `development` to `main` with the exact pushed SHA.
- **Database deployment** runs automatically in GitHub Actions for both environments. Each protected workflow uses its own direct migration-role `DATABASE_URL` to run `db:migrate` and `db:check` before deploying the API and then Studio. Either failure stops deployment. Vercel builds never run migrations. See [database deployment](docs/cloud/accounts.md#database-deployment) for permissions, rollback and credential rotation.
- **Cost** starts at $0 on the proposed free tier. The [estimate](docs/cloud/accounts.md#options-compared) is $1.94/month for 15 CU-hours and 1 GB on the paid plan before backups. Review before exceeding $5/month.

### Vercel

Two projects from the same repo:

- **Web** — Set the Root Directory to `apps/web`. Set `NEXT_PUBLIC_API_URL` to the public API URL and `NEXT_PUBLIC_SITE_URL` to the public web origin (for example, `https://clickcue-umber.vercel.app`). Redeploy after changing these settings.
- **API**: Root Directory `apps/api`, env `GOOGLE_TTS_API_KEY`, `WEB_ORIGIN` (web origin), `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and `NODE_OPTIONS=--experimental-require-module`.

`NODE_OPTIONS=--experimental-require-module` is required because Vercel disables `require(esm)` by default, while `@fastify/middie` (inside `@nestjs/platform-fastify`) still loads the ESM-only `path-to-regexp` with `require()`. Add it to the API project's Environment Variables for Production/Preview, then redeploy — environment changes only apply to new deployments.

The Nest API runs as a Vercel Function (Fluid compute). Do not rely on disk; server TTS caching is not used — audio is cached in the client and embedded in `.mcue`.

### Docker / VPS

A Dockerfile is prepared but has not been tested on the original development machine (no local Docker). Steps:

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
# root .env: DOMAIN, API_DOMAIN, NEXT_PUBLIC_API_URL, optional NEXT_PUBLIC_SITE_URL
# apps/api/.env: WEB_ORIGIN, GOOGLE_TTS_API_KEY, Upstash
docker compose up -d --build
```

- `web` on port 3000, `api` on port 3001 (not published), `caddy` handles HTTPS for `DOMAIN` and `API_DOMAIN`.
- Point DNS for `DOMAIN` and `API_DOMAIN` to the VPS before starting so Caddy can obtain certificates.
- The API reads `apps/api/.env` via Compose. The root `.env` supplies the web build arguments and both Caddy domains.

## Known limitations

- ClickCue saves projects as `.mcue`. WAV and stem export are permanently out of scope. You can still load local WAV files as references.
- The optional account controls are available for testing. Song sync and sharing are off by default and available for local testing. Payments are unavailable. See the [account](docs/cloud/accounts.md), [sync](docs/cloud/sync.md), [sharing](docs/cloud/sharing.md) and [assistant](docs/cloud/assistants.md) designs.
- Separate multi-bus output per musician is not supported by browsers; stereo output to a mixer is used.
- Level meters are RMS dBFS without LUFS calibration or peak hold; lane mute is session-only (resets on reload/project open).
- Global server TTS audio cache is deferred; reuse goes through the client IndexedDB cache + `.mcue` embed.
- The service worker runs in production builds on HTTPS or localhost. Browser storage can be cleared and local tracks can require reconnection after a reload.
- MIDI requires a compatible browser, site permission and a controller with Note or CC press and release messages. Keyboard and touch controls remain available.

## Roadmap / ideas

- Accounts and cross-device projects (prerequisite for any server-side features). The [account](docs/cloud/accounts.md), [sync](docs/cloud/sync.md) and [sharing](docs/cloud/sharing.md) designs are ready. Shipping them needs its own issue.
- [MCP connections](docs/cloud/assistants.md#connection-api) are available for local protocol tests. Connected apps can read chosen songs and propose drafts with permission. With playback stopped, open **Song actions → Review assistant drafts** in the Studio editor. Compare, accept or reject the proposal there. Undo restores an accepted draft in one step. With [speech permission](docs/cloud/assistants.md#limits-logs-and-cost), an assistant can generate cues before proposing a draft. Accepted recordings sync and play offline.

## Contributing

Contributions are welcome! Read [CONTRIBUTING.md](CONTRIBUTING.md) for the setup, test/build expectations, commit style, and licensing note on contributions.

- [Code of Conduct](CODE_OF_CONDUCT.md) — Contributor Covenant 2.1
- [Security Policy](SECURITY.md) — please report vulnerabilities privately, not in public issues
- [Issues](https://github.com/reskimulud/clickcue/issues) — bug reports and feature requests use the templates

## License

[MIT](LICENSE) © 2026 Reski Mulud Muchamad

ClickCue is an independent project and is not affiliated with Google. Google Cloud Text-to-Speech usage is subject to Google's own terms and pricing. "ClickCue" name and logo are not covered by the MIT license for use as a product identity.
