# ClickCue

A web app for building click tracks and voice cues (Google TTS) for musicians using in-ear monitoring. No login, projects are stored on the device, it works offline, and projects can be shared as `.mcue` files.

The interface supports English and Indonesian. Use the language toggle in the top bar to switch languages; the preference is saved in `localStorage`. By default the app follows the device language: Indonesian devices get Indonesian, everything else gets English.

## Repo layout

```
apps/web   Next.js 16 (landing page + /studio, PWA, Web Audio engine, .mcue)
apps/api   NestJS 12 + Fastify 5 (Google TTS proxy, rate limit, daily budget)
```

All packages are pinned exactly; `package-lock.json` is committed. Verified versions at scaffold time: Node 26.15.1 LTS, Next 16.5.3, React 19.3.1, TypeScript 7.1.2, NestJS 12.7.6, Fastify 5.12.10. Build & tests have also been run on Node 25.2.1.

## Local development (no Docker)

```bash
npm install
npm run dev       # both: api http://localhost:3001 + web http://localhost:3000
npm run dev:api   # http://localhost:3001  (NestJS + Fastify)
npm run dev:web   # http://localhost:3000  (Next.js)
```

Environment:

- `apps/api/.env` — see `.env.example`. At minimum set `GOOGLE_TTS_API_KEY` so the Generate button works.
- `apps/web/.env.local` — `NEXT_PUBLIC_API_URL=http://localhost:3001`.
- Without Upstash, rate limits and the daily budget are kept in memory per process (fine for dev; serverless production requires Upstash).

Other scripts:

```bash
npm test            # unit tests for timeline, .mcue, TTS cache keys, API validation/budget
npm run build       # build API + web
npm run audit:ci    # npm audit --omit=dev --audit-level=high (CI gate)
```

## TTS setup (Google Cloud)

1. Enable the Cloud Text-to-Speech API on a Google Cloud project with billing enabled.
2. Create an API key and set `GOOGLE_TTS_API_KEY` in the API env. The key is server-only.
3. Set a **quota limit** (characters/day) and a **budget alert** in Google Cloud.
4. Optional: restrict `WEB_ORIGIN`, `TTS_DAILY_CHAR_LIMIT` (default 200,000 characters/day), `TTS_RATE_LIMIT` (default 30 requests / 10 minutes / IP).

The default voice uses Google's `id-ID` selection (WaveNet/Standard count toward the monthly free tier). You can set a voice manually per cue, e.g. `id-ID-Wavenet-A`.

The rate limit and budget counter use Upstash Redis REST (no SDK):

```
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...
```

## Usage flow

1. `/studio` — project title, new/open/save actions, and song info in the editor project bar; arrangement timeline on the right, contextual inspector on the left (no page scroll on desktop). Click the ruler to move the playhead and select a section; click a cue block to edit it; click/use the reference lane to select reference audio. Cue blocks and the reference waveform can be dragged directly on the timeline. Cue block width follows rendered audio duration (falling back to text width when not rendered); durations are cached in memory only. When a section is selected, the inspector also shows a collapsible section list: drag the handle to reorder sections, or use the copy button to append a `Copy of <name>` duplicate (with its cues) at the end.
2. Click **+ Cue at playhead**, enter the text, then press **Generate** or **Render all cues**.
3. Choose a local reference audio file (not uploaded; the project file only stores its SHA-256 fingerprint). Reference offset (seconds, positive = starts later) is saved in the project; the waveform is computed in memory only.
4. Each lane (Click, Cue, Reference) has volume 0–150% (saved in the project) and mute/unmute (session-only, not saved). Volume/mute changes apply immediately during playback. Per-lane dB meters (post-fader) and a master meter are in the panel; the scale is RMS dBFS −60…0, not LUFS.
5. **Play** in the editor plays click + cue + reference (same mix) from the playhead without count-in. **Save .mcue** → ZIP containing `project.json` + `audio/*.mp3`.
6. **Live Mode**: Space starts/stops, left/right arrows jump sections (restarts that section with count-in), Esc stops; the same reference offset and mix are used.

Stereo output to audio interface → mixer/IEM. Not for Bluetooth or phone speakers.

## Language / i18n

- Translations live in `apps/web/src/lib/i18n.ts` (`translations` keyed by locale, English keys as the source of truth).
- `LOCALES` lists the supported locales; add a locale by adding it to `LOCALES`, `LANGUAGE_NAMES`, and the `translations` map. Remove a locale by deleting its entry.
- `getLocale()` reads `localStorage` (`locale`) first, then falls back to `navigator.language`: `id*` → Indonesian, everything else → English. `setLocale()` persists the choice.
- The toggle in the top bar is rendered by `apps/web/src/components/LanguageToggle.tsx`.

## `.mcue` format

- ZIP with no extra compression (MP3 is already compressed).
- `project.json`: `format`, `id`, `updatedAt`, `song` (title, sections, cues, reference fingerprint, referenceGain, clickGain, cueGain, referenceOffset), `audio` (cache key → mimeType). All gains are clamped to 0–1.5; legacy projects without `referenceOffset`/gains are migrated to 0 offset and defaults 1 (click/cue) / 0.7 (reference). Mute state is not saved.
- `audio/<cacheKey>.mp3`: TTS output referenced by cues.
- Reference audio is stored only as `{ name, size, sha256 }`. When a project is opened on another device, the app asks for the matching file (hash match); Chrome/Edge can remember a `FileSystemFileHandle`, Safari/iPad re-picks the file.
- Device TTS cache lives in IndexedDB (`tts`), project autosave in `kv`, reference handles in `handles`.

## Deployment

### Vercel (first stage)

Two projects from the same repo:

- Web: Root Directory `apps/web`, env `NEXT_PUBLIC_API_URL` = public API URL.
- API: Root Directory `apps/api`, env `GOOGLE_TTS_API_KEY`, `WEB_ORIGIN` (web origin), `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `NODE_OPTIONS` = `--experimental-require-module` (Vercel disables `require(esm)` by default; `@fastify/middie` inside `@nestjs/platform-fastify` still needs it).

The Nest API runs as a Vercel Function (Fluid compute). Do not rely on disk; server TTS caching is not used yet — audio is cached in the client and embedded in `.mcue`.

### VPS (Docker)

A Dockerfile is prepared but not tested on this machine (no local Docker). Steps:

```bash
cp .env.example .env   # fill DOMAIN, API_DOMAIN, NEXT_PUBLIC_API_URL, WEB_ORIGIN, GOOGLE_TTS_API_KEY, Upstash
docker compose up -d --build
```

- `web` on port 3000, `api` on port 3001 (not published), `caddy` handles HTTPS for `DOMAIN` and `API_DOMAIN`.
- Point DNS for `DOMAIN` and `API_DOMAIN` to the VPS before starting so Caddy can obtain certificates.
- `apps/api/.env` is not used in Docker; env vars come in through compose `env_file`.

## Known limitations

- No WAV/audio export; `.mcue` is the only export format.
- No login/accounts, server projects, or payments yet.
- Separate multi-bus output per musician is not supported by browsers; stereo output to a mixer is used.
- Level meters are RMS dBFS without LUFS calibration or peak hold; lane mute is session-only (resets on reload/project open).
- Global server TTS audio cache is deferred; reuse currently goes through the client IndexedDB cache + `.mcue` embed.
- The service worker is registered only in production builds and the app-shell cache is runtime-only (open `/studio` once while online before going offline).
- Web MIDI is not implemented yet; live control is keyboard-only.
