# Contributing to ClickCue

Thanks for taking the time to contribute! This guide covers how to set up the repo, what we expect in a pull request, and how contributions are licensed.

By participating in this project you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md). For security issues, please follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Ways to contribute

- Report bugs with the bug report template (include logs, but **never paste API keys or `.env` contents**).
- Suggest features or UX improvements using the feature request template.
- Improve docs, translations (English/Indonesian), tests, or accessibility.
- Submit pull requests for open issues. For larger changes, open an issue first so we can agree on the approach.

## Development setup

Use Node.js 26 and npm. CI pins Node.js 26.15.1.

```bash
git clone https://github.com/reskimulud/clickcue.git
cd clickcue
npm ci
cp .env.example .env
cp apps/api/.env.example apps/api/.env
npm run dev
```

- Web: http://localhost:3000 — API: http://localhost:3001
- Root `.env` holds web/Docker variables; `apps/api/.env` holds API variables. Voice generation needs `GOOGLE_TTS_API_KEY` in `apps/api/.env` (server-only). Everything else works without it.
- Never commit `.env` files, real API keys, or tokens.

## Project conventions

- **No new runtime dependencies without discussion** — packages are pinned exactly and the dependency tree is kept small on purpose.
- **TypeScript strict mode** is on. Keep API code ESM (`"type": "module"`) with explicit `.js` extensions on relative imports.
- **Keep the scope of a PR tight** — one feature or fix per PR. Avoid drive-by refactors.
- **UI text is bilingual** — add new strings to `apps/web/src/lib/i18n.ts` for both English (`en`) and Indonesian (`id`).
- **Tech notes**:
  - Next.js version has breaking changes from older releases — read the relevant docs in `node_modules/next/dist/docs/` before changing Next.js APIs.
  - Project data lives in the browser (IndexedDB + `.mcue`). Do not add server-side storage of user projects/audio without an explicit design discussion.
  - Reference audio must stay local (never uploaded).
- Use Prettier for JS, TS and CSS. Run `npm run format` to apply the shared style and review your diff.
- Keep components focused on a single responsibility. Split by behavior or UI section when a file becomes hard to follow. See the [file size guidelines](docs/testing.md#file-size-guidelines).

### Studio folder structure

Keep route composition and styles in `app/studio`. Follow the feature folders already used by Landing and Tutorial for the React code.

```text
apps/web/src/
├── app/studio/
│   ├── page.tsx           Route metadata and client entry
│   ├── studio.css         Ordered imports for this route
│   └── styles/            Shell, editor, inspector, Live Mode and responsive rules
├── components/studio/
│   ├── StudioClient.tsx   Restores the project and connects the feature hooks
│   ├── editor/            Project bar, transport, mixer, timeline and track layout
│   ├── inspector/         Section, cue and reference controls
│   ├── live/              Performance view
│   └── hooks/             Project state, audio lifecycle and interactions
└── lib/                   Audio engine, timeline calculations, file format and storage
```

Use PascalCase for components, `useCamelCase` for hooks and camelCase for helpers. Keep Studio-wide controls and types at the feature root. Move a component up to `components/` when another feature uses it. Keep session state above the mode switch so that returning to Editor preserves selection, zoom and mix. See [the regression suites](docs/testing.md#browser-suites) when changing these boundaries.

## Tests and checks

Run these checks from the repository root before opening a pull request.

```bash
npm run check
npm run build
npx playwright install --with-deps --no-shell chromium firefox webkit
npm run test:e2e
```

Install browsers once and after Playwright upgrades. CI runs the checks on pull requests and pushes to `main`, with broader browser coverage on weekly and manual runs. The [testing guide](docs/testing.md) explains the suites, local setup and how to review failures.

If your change affects UI or API behavior, add or update tests (web tests use `node --import tsx --test`, API tests use the same runner). For API changes, verify `npm run dev` still starts both apps and, when relevant, that logs show the expected error paths.

## Commit messages and branches

Use short, conventional-style commit subjects scoped by area, e.g.:

```text
fix(api): emit ESM for NestJS 12 on Vercel
feat(studio): add section reorder controls
docs(readme): add architecture diagram
```

Branch from `main`, keep history clean, and rebase or merge `main` before requesting review. Do not force-push shared branches.

## Pull request checklist

- [ ] The change is focused and linked to an issue (if applicable).
- [ ] `npm run check`, `npm run build` and the relevant browser tests pass locally.
- [ ] New behavior has tests or a clear manual verification note.
- [ ] New UI strings exist in both `en` and `id`.
- [ ] No secrets, `.env` files, or user audio are included.
- [ ] Screenshots/GIFs are attached for UI changes.

## Licensing of contributions

ClickCue is released under the [MIT License](LICENSE).

By submitting a contribution (pull request, patch, or any other form), you confirm that:

1. You are the author of the work and have the right to submit it.
2. Your contribution is licensed to the project under the MIT License, and it may be distributed as part of ClickCue under the project's current license.
3. You grant the project maintainer permission to relicense your contribution as part of future versions of ClickCue (for example, if the project's license ever changes). Your copyright is retained; you will be credited through the git history.

If you are contributing on behalf of an employer or organization, make sure you have permission to submit the work under these terms. For substantial corporate contributions, open an issue first so we can arrange a simple written agreement.

## Questions

Open a GitHub issue or reach the maintainer at [reski.mulud@gmail.com](mailto:reski.mulud@gmail.com).
