# ClickCue architecture

The browser owns the project, audio files and playback. The NestJS API validates voice requests and applies usage limits before contacting Google TTS. See the [system diagram](../README.md#architecture) and [testing guide](testing.md).

## Web source tree

```text
apps/web/src/
├── app/
│   ├── (landing)/       Home page at /, local font and landing styles
│   ├── studio/          /studio route and Studio styles
│   └── tutorial/        Shared layout, index, [slug] pages and tutorial styles
├── components/
│   ├── hooks/           Hooks used by multiple features
│   ├── landing/         Header, sections, demo, showcase and hooks/
│   ├── studio/          Editor, inspector, live view and hooks/
│   └── tutorial/        Navigation, articles, screenshots and hooks/
├── content/
│   ├── i18n/            English and Indonesian UI messages by feature
│   └── tutorial/        Chapter data, screenshots, videos and lesson metadata
└── lib/                 Playback, mixing, project files, storage and shared helpers
```

### Where to put a change

- Keep routes in `app/`. Pages and layouts provide metadata, static parameters and the client entry point. The `(landing)` route group keeps home page files together without changing the public URL.
- Keep UI and interaction hooks under the owning feature in `components/`. Shared controls such as `Brand`, `LanguageToggle` and `LessonVideo` live directly under `components/`. Shared hooks live in `components/hooks/`.
- Each route imports one CSS entry file. Keep its ordered imports under `styles/` with responsive overrides last. Global styles and shared controls stay at the application level.
- Use PascalCase for components, `useCamelCase` for hooks and camelCase for helpers. Keep browser APIs inside event handlers, lifecycle hooks or guarded helpers so static rendering can run without a browser.

### State and media

| Feature | Owner | Behavior to preserve |
| --- | --- | --- |
| Landing | `LandingClient` and `useSoundCheck` | Load the demo on demand. Stop it when the walkthrough starts, reset the player on demo playback and dispose audio on navigation. |
| Studio | `StudioClient` and `studio/hooks/` | Keep project, selection, zoom and mix above the Editor and Live Mode switch. Group controls under `editor/`, `inspector/` and `live/`. |
| Tutorial | `TutorialShell` and `tutorial/hooks/` | Share progress across the sidebar, mobile drawer and article. Clear search when navigating to another lesson. Load YouTube only after a play action. |
| Language | `useLocale` and `lib/preferences.ts` | Render English on the server. In the browser use the saved locale, then browser language. Keep the document language in sync. |

Language and reading progress use separate local storage keys. The preferences helper listens for updates from other tabs and signals changes in the current tab. When storage is blocked, changes survive client navigation until a full reload.

### Content changes

Add UI messages to the matching file in [content/i18n](../apps/web/src/content/i18n). English defines the keys. Supply the Indonesian translations with the same placeholder sequence. The shared translation helper is in [lib/i18n.ts](../apps/web/src/lib/i18n.ts).

Edit lessons in [tutorial/chapters](../apps/web/src/content/tutorial/chapters). Register new chapters in reading order in `lessons.ts`. Slugs identify static URLs, saved progress and poster assets. Keep them stable. Supply both languages for lesson copy and screenshot descriptions. Check the [poster mapping](../apps/web/src/content/tutorial/social.ts) when adding a video. Videos are [hosted on YouTube](cloud/tutorial-videos.md).

## Studio editor behavior

Read the part that covers the feature you are changing.

### Editor commands

[EditorCommands](../apps/web/src/components/studio/editor/EditorCommands.tsx) mounts only in the Editor. Its [command hook](../apps/web/src/components/studio/hooks/useEditorCommands.ts) routes buttons, shortcuts and context menus to existing history, clipboard and section operations. Keep labels, menu order and shortcut mappings in [editorCommands.ts](../apps/web/src/lib/editorCommands.ts). The keyboard listener defers to native text editing, composition, drags and open dialogs. Menus use a modal dialog and return focus to the opener, a neighboring item or the timeline actions button. Live Mode owns its own transport shortcuts.

### Snap and rehearsal

[Timeline](../apps/web/src/lib/timeline.ts) resolves grid steps within the local section. Musical positions use one-based bars and beats with optional ticks. [Rehearsal state](../apps/web/src/components/studio/hooks/useRehearsal.ts) keeps the Editor grid and range outside history. A section follows its ID. Custom boundaries follow section, bar, beat and tick or the song end. Removing an anchor or shortening the range below one beat clears it.

The [scheduler](../apps/web/src/lib/loopScheduler.ts) builds one ordered list for the half-open interval [A, B). Each pass uses the original audio clock plus the pass index times the duration. Reference starts seek into local buffers on each pass. Live runs ignore the Editor range.

### Cue selection and clipboard

[useCueClipboard](../apps/web/src/components/studio/hooks/useCueClipboard.ts) keeps the selection mode and clipboard in memory for one project session. History snapshots include the selected cue IDs and range anchor. Selection and copy leave the song unchanged. Cut, paste, duplicate and delete each call `updateSong` once.

[Clipboard entries](../apps/web/src/lib/cueClipboard.ts) hold speech settings, mix settings, available audio keys and offsets in [musical beats](../apps/web/src/lib/cuePlacement.ts). Paste and duplicate validate all destinations before assigning new IDs. Equal positions retain their order. No clipboard data, selection state or reference files are added to the project format.

### Editor history

[useProjectHistory](../apps/web/src/components/studio/hooks/useProjectHistory.ts) owns the active project and selection across mode changes. Route song mutations through `updateSong`. Supply a stable field identifier for typing and mark continuous pointer controls with `data-history-drag`. The [history functions](../apps/web/src/lib/projectHistory.ts) group input on the same field within 600 ms. Blur, Enter, a new selection or another edit ends the group. Drag previews skip autosave until release. Cancellation restores the starting snapshot.

Undo and redo share 100 steps and an estimated 8 MiB budget. Each entry counts twice the JSON string length of the song and selection, including shared records. The estimate excludes the active project, transient drag state, engine memory and JavaScript object overhead. Distant steps expire first. An individual snapshot larger than the budget cannot be kept. Zoom, playhead, session mute, decoded buffers, reference files and file handles stay outside history.

[useProject](../apps/web/src/components/studio/hooks/useProject.ts) resets the stacks on project replacement. [Cue render bindings](../apps/web/src/lib/cueRenders.ts) match generated audio by cue ID and normalized speech inputs. A late render cannot replace the song. History traversal invalidates pending render and file operations. The current song alone goes through `cleanProject` for autosave and portable files.

## Audio and storage boundaries

- `lib/timeline.ts` calculates positions and event timing. `lib/audio.ts` schedules Web Audio sources and manages their lifecycle. `lib/mix.ts` calculates gains, mute targets and meter levels for Studio and the demo.
- In Live Mode, `useMidiController` owns MIDI permission, input selection and cleanup. `useMidiMapping` reads per-input preferences, learns controls and forwards presses to `usePlayback`. [MIDI helpers](../apps/web/src/lib/midi.ts) validate saved mappings and track held switches. No MIDI state enters the project or audio graph.
- Live Mode uses `usePreflight` for inventory and offline status. `useSoundCheck` owns the temporary test context and shares the playback decoder cache. `useWakeLock` owns a screen lock for the lifetime of the Live view.
- `public/sw.js` handles shell caching. `lib/offlineReadiness.ts` asks the controlling worker to verify or prepare Studio assets and checks project storage independently. See [Live Mode preflight](live-preflight.md).
- The optional [sync client](../apps/web/src/lib/cloudApi.ts) and API use the same [song contract](../apps/api/src/contracts/song.ts). This folder contains pure validation functions only. [Version writes](../apps/api/src/accounts/revision.service.ts) and all PostgreSQL access stay in NestJS. The local launcher passes only the sync switch to Next.js. [StudioSync](../apps/web/src/lib/studioSync.ts) resumes only previously enabled songs for the active owner. It queues snapshots in a separate `clickcue-sync` database and sends them independently of editor saves.
- [ShareController](../apps/api/src/accounts/share.controller.ts) manages links for authenticated owners. Recipient requests under `/account/shared` use only the share header and separate request limits. [ShareService](../apps/api/src/accounts/share.service.ts) checks the selected revision for every read, including each clip.
- [CloudLibrary](../apps/web/src/lib/cloudLibrary.ts) verifies the selected version and clips. Studio resumes tracking in `loadProject` before restoring references or waiting for earlier autosaves.
- IndexedDB stores project recovery data, rendered cue audio and local file handles. The `.mcue` file includes rendered cues and reference metadata. Reference recordings stay on the device.
- The web client sends cue text and voice settings to `POST /tts`. The API checks input, per-IP limits and the daily character budget. Tests inject requests into Fastify and mock outgoing Google and Redis calls.
- [AccountControls](../apps/web/src/components/studio/account/AccountControls.tsx) mounts only in builds with the account proxy enabled. [useAccount](../apps/web/src/components/studio/hooks/useAccount.ts) checks the session asynchronously. [useProjectSave](../apps/web/src/components/studio/hooks/useProjectSave.ts) serializes autosaves and commits the current project and its cue clips before the Google redirect. No identity enters the static shell, song or archive.
- [AccountModule](../apps/api/src/accounts/account.module.ts) registers separate controllers and services for Google accounts, project ownership and maintenance. Guards check request origin, rate limits and session ownership. Pipes validate DTOs, and [account models](../apps/api/src/accounts/account.model.ts) narrow the fields passed between layers.
- [McpModule](../apps/api/src/mcp/mcp.module.ts) serves [assistant discovery and OAuth](cloud/assistants.md#connection-api) behind the web origin. The API checks each grant against the live account session and chosen songs. The [tools](../apps/api/src/mcp/tools.ts) expose arrangement fields and optionally collect drafts. The [draft service](../apps/api/src/mcp/draft.service.ts) serializes proposals and owner answers on the project row. Keep MCP libraries, client metadata requests and signing keys on the server. The [consent page](../apps/web/src/app/assistant/connect/page.tsx) uses a verified request. The Assistants page lists [Connected assistants](../apps/web/src/components/assistants/ConnectedAssistants.tsx). The active song’s actions in the stopped editor include [draft review](../apps/web/src/components/assistants/DraftReview.tsx). The API and web share [change rules](../apps/api/src/contracts/draft.ts) and [timing calculations](../apps/api/src/contracts/song-view.ts). The [speech service](../apps/api/src/mcp/speech.service.ts) reserves the grant’s remaining characters for missing speech before calling the shared NestJS voice service. [Studio preview](../apps/web/src/lib/draftSpeech.ts) verifies each downloaded MP3 in memory. Acceptance saves the song and its recordings together and enters editor history as one edit. The [answer queue](../apps/web/src/lib/draftAnswers.ts) retries alongside sync for the confirmed account.
- Only the NestJS API owns the [Prisma schema](../apps/api/prisma/schema.prisma) and [account database](../apps/api/src/accounts/account-database.ts). Run [migrations](cloud/accounts.md#database-deployment) in a release job. Studio never connects to PostgreSQL.
- A [private operations runner](cloud/release.md#scheduled-operations) takes daily PostgreSQL backups separately from the API. A [restore](cloud/release.md#restore-and-deletion-replay) needs a current authoritative record of surviving owners and projects. It drops old access state and replays deletions before commit. The API's authenticated cleanup endpoint runs independently of public feature switches.
- `apps/prototype` tests proposals for optional cloud services and is never deployed. Production code must not import it. Start with the [account](cloud/accounts.md), [sync](cloud/sync.md), [sharing](cloud/sharing.md) and [assistant](cloud/assistants.md) designs.
