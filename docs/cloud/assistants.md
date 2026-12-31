# Drafts from AI assistants

Design decision for [#40](https://github.com/reskimulud/clickcue/issues/40), part of [phase 6](https://github.com/reskimulud/clickcue/issues/35). It builds on the [account](accounts.md) and [sync](sync.md) designs. Provider documentation was checked on 28 December 2026.

## Decision

**Approach.** A musician connects an AI assistant they already use to chosen synced songs through a remote [MCP](https://modelcontextprotocol.io/specification/2026-07-28) server. The assistant can read those songs, generate speech within a limit and send drafts. Only the musician can turn a draft into a new version, inside ClickCue.

**Speech.** An assistant can only place a cue precisely when it knows how long the words take. #40 asks for explicit confirmation of paid speech. The maintainer decided that a separate permission with a character limit is that confirmation, because asking for each text would interrupt every placement.

**Current status.** Local tests can use discovery, OAuth, the [connection page](../../apps/web/src/components/assistants/ConnectPage.tsx) and [Connected assistants](../../apps/web/src/components/assistants/ConnectedAssistants.tsx) on the Assistants page in Account. The default is off. The [API tools](../../apps/api/src/mcp/tools.ts) read selected songs and collect drafts with permission. The [Studio review dialog](../../apps/web/src/components/assistants/DraftReview.tsx) supports acceptance, rejection and one-step undo. The [speech service](../../apps/api/src/mcp/speech.service.ts) requires separate consent and shares Studio’s voice budget. Public activation waits for release testing.

The [prototype](../../apps/prototype/src/assistantTools.ts) contains the server, the [draft rules](../../apps/prototype/src/draft.ts) and three screens: [connect](../../apps/prototype/src/assistant/ConnectPage.tsx), [review a draft](../../apps/prototype/src/assistant/DraftReview.tsx) and [connected assistants](../../apps/prototype/src/assistant/ConnectedAssistants.tsx). It is never deployed.

## Rules

1. No tool can apply a draft. The musician accepts it on a screen that no assistant can operate.
2. An assistant sees only the songs chosen for it. Every call checks this in the database.
3. A wrong draft is refused as a whole. ClickCue never corrects it silently.
4. A draft fits only the version that the assistant read. It is never merged into a newer one.
5. Looking at a draft writes nothing and generates no speech.
6. An assistant generates speech only with its own permission and up to a fixed number of characters.
7. Without the integration, songs, sync, sharing and offline playback work as before.

## Data flow

```mermaid
flowchart LR
  AI["Assistant app<br/>and its provider"]
  subgraph APIService["NestJS API via the web origin"]
    OAuth["/account/oauth2<br/>sign-in and consent"]
    MCP["/mcp<br/>four tools"]
    Review["/account/projects/:id/drafts"]
    Sync["/account/projects/:id/revisions"]
  end
  Voice["Voice service<br/>Google Text-to-Speech"]
  DB[("PostgreSQL<br/>connection · draft · speech · versions")]
  subgraph Browser["Musician's browser"]
    Consent["Connect page"]
    Screen["Review screen"]
    Song[("Open song")]
  end
  AI -- "asks for access" --> OAuth
  Consent -- "chosen songs" --> OAuth
  AI -- "read, generate, propose" --> MCP
  MCP -- "allowed texts" --> Voice
  OAuth --> DB
  MCP --> DB
  Review --> DB
  Screen -- "read, accept or reject" --> Review
  Screen -- "accept" --> Song
  Song -- "new version" --> Sync
  Sync --> DB
```

What the assistant reads leaves ClickCue for the company behind it. The connect page says so before the musician chooses a song.

## Tools

| Tool | Input | Result | Writes |
| --- | --- | --- | --- |
| `list_songs` | Nothing | ID, title and version of each chosen song | Nothing |
| `read_song` | Song ID | Title, version, sections, cues and its own waiting draft | Nothing |
| `generate_speech` | `song` and 1–20 `lines` with `text`, `language` and optionally an existing `cue` ID | Length of each text and the characters left | Speech beside the song |
| `propose_changes` | Song ID, version and 1 to 200 changes | Draft ID, whether it waits or was answered, and where changed cues end | A draft |

A [change](../../apps/api/src/mcp/draft.dto.ts) adds, updates, moves or removes a section, or adds, updates or removes a cue. The schema accepts no other field, so a draft cannot name a voice, a volume, a recording or a file.

| Shown to the assistant | Never shown |
| --- | --- |
| Title | Reference recordings, their names, sizes and fingerprints |
| Name, tempo, meter, bars and subdivision of each section | Cue audio, voice, volume, pan and mix |
| Position, text and language of each cue, and how long its speech takes | Email address, account ID and share links |
| | Songs that were not chosen |

## Permissions

| | Assistant with read access | Also allowed to send drafts | Musician |
| --- | --- | --- | --- |
| Read chosen songs | Yes | Yes | Yes |
| Send a draft | No | Yes | Not needed |
| Generate speech | No | Only with a third permission, up to 5,000 characters | Yes, in Studio |
| Change or delete a song, create links | No | No | Yes |
| Accept, reject or undo a draft | No | No | Yes |

- **Nothing is chosen in advance.** The connect page lists the synced songs with empty boxes and asks separately about drafts and about speech.
- **The address identifies the app.** An app can claim any name, so the page also shows the domain that its identity and the return address use.
- **Each connection asks again.** A remembered consent would skip the choice of songs.
- **The connection decides, not the token.** An access token is valid for 8 hours and cannot be recalled. Each request therefore looks up the stored connection. There are no refresh tokens.

| Event | Next call of the assistant | Its draft and speech |
| --- | --- | --- |
| Disconnect | Refused | Stay for up to 7 days |
| 8 hours pass, or the session behind it ends | Refused | Stay for up to 7 days |
| Sign out, also from another device | Refused | Stay for up to 7 days |
| Connect again, with the same or other songs | Sees only the new choice, with a new character count | Stay for up to 7 days |
| Delete the cloud copy | The song looks like one that never existed | Deleted |
| Delete the account | Refused | Deleted |

A refused assistant is told to ask for access again. Connecting the same app within 8 hours also makes its earlier token work again, with the new choice of songs.

## Cue length and position

A cue starts at a bar and beat, but its speech has a length in seconds. `read_song` therefore gives each recorded cue its `seconds`, the position where it `ends` and the cue it `overlaps`. ClickCue works these out from the tempo of every section, so the assistant does not have to. A cue that speaks past the end of the song has no end position.

The usual order is to read the song, generate the new texts, choose positions and send the draft. The answer to the draft shows the ends and overlaps once more, so the assistant can correct it.

- **Length.** The server adds up [the frames of the MP3 file](../../apps/api/src/contracts/mp3.ts) and needs no audio decoder. It stores the length with each recording. The two demo cues give 0.936 and 1.032 seconds, the same as macOS reports. Silence at the end of a recording counts.
- **Voice.** A new cue uses the default voice of its language. An existing cue keeps its own voice and speed, which the assistant never sees. If the musician picks another voice later, the length changes and the position needs another look.
- **Storage.** Generated speech waits in its own table under the [same signature as Studio](../../apps/api/src/contracts/speech.ts) for the same words and voice. An accepted draft brings the recording along, so nobody pays for it twice. A draft never adds speech to a cue that it leaves alone.
- **Known texts are free.** The server checks normalized text, language, voice and speed against recordings in this song and its unexpired draft speech. Matching lines within a batch share one request. Google receives only the text, voice parameters and MP3 settings. Account IDs, song files and reference recordings stay out of provider requests.

## Drafts

| Situation | Result |
| --- | --- |
| Value outside the song model, such as 900 BPM | Refused with the field and the limit |
| Unknown section or cue, or a cue behind the end of its section | `INVALID_DRAFT` with the number of each wrong change |
| No change, or no section left | `INVALID_DRAFT` |
| Song changed after it was read | `SONG_CHANGED`. The assistant reads it again. |
| Song not chosen, deleted or owned by someone else | `SONG_NOT_FOUND` for all three |
| Connection without permission for drafts | `READ_ONLY` |
| Another draft for the same song | It replaces the waiting one of this assistant, never one of another assistant |
| Same draft sent again after a lost answer | The same draft. One that was answered does not come back for 7 days, and repeating it does not replace a newer draft. |
| Speech without its permission | `SPEECH_NOT_ALLOWED` |
| Another request is generating the same speech | `SPEECH_BUSY`. Wait for that batch before retrying. |
| Minute or daily limit reached | `SPEECH_THROTTLED`. The connection keeps its remaining characters. |
| More characters than are left | `SPEECH_LIMIT` with the number left. Nothing is generated. |
| Voice service fails for some texts | `SPEECH_UNAVAILABLE`. What worked is kept, so the same call only generates the rest. |

`sanitizeSong` repairs `.mcue` files and would turn 900 BPM into 320. A draft must not use it, because the musician would review something that nobody proposed.

**Change.** An assistant edits its draft by sending all changes again. It can read its waiting draft with `read_song`, also in a new conversation. An answer from the musician always names the exact changes that were on screen. Accepting or rejecting them never touches a newer draft that nobody has looked at. After the answer, the next draft is a new one. ClickCue cannot tell a late repeat of an unanswered draft from a deliberate return to it, so the last request wins.

**Answer.** ClickCue keeps only a fingerprint of an answered draft, for 7 days. Until then a repeated request gets `answered`, also when a newer draft had already replaced the one on screen. A request can still be running when the musician answers. Storing a draft and storing an answer therefore take turns for each song, and a request looks for the answer again right before it stores anything.

**Review.** With the synced song open and playback stopped, choose **Song actions → Review assistant drafts** in the Studio editor. The dialog fetches drafts on demand. It never interrupts rehearsal or requests speech. Refresh it to see newer proposals. Check the assistant domain, version and expiry before deciding. The screen compares the two songs themselves and never shows a description from the assistant. It lists each changed section and cue, the old and new length of the song, how many changed cues have new speech, and how many have none yet, with their characters.

**Song versions.** A waiting local change must finish syncing first. Resolve any conflict before accepting a proposal. If the proposal is for the latest cloud version and this device is behind, open that version first. Reject drafts for older versions or ask the assistant for a new one. Rejection needs a connection and leaves the song and history untouched.

**Accept.** The browser applies the draft to the open song and sends it as one version through [sync](sync.md). Without a connection the change stays on the device and is sent later. If another device was faster, the usual [conflict choice](sync.md#versions) appears. If the song on screen changed in another tab, nothing is replaced. Studio checks the open song and sync link, then compares the autosave again inside the IndexedDB write transaction. This transaction stores a pending answer with the local song. It contains the account, project, draft digest and expiry. A confirmed session for the same account retries delivery, including after a reload. Delivery stops at the original expiry. The next sync removes expired receipts. Account deletion clears them on this device.

**Undo.** The previous song returns as another version, including its cue audio. In Studio, a draft becomes one step in the project history.

**Changed words.** A cue with new text or a new language loses its recording and stays silent, unless speech for the new words exists. A new language also resets the voice, because a voice belongs to one language.

## Instructions hidden in songs

A title or cue can contain text that tries to steer the assistant, for example in a copy of a shared song. ClickCue cannot prevent an assistant from following it. It limits the result:

- Such text can change a song only through a draft, which the musician sees as a plain list of changes.
- It can spend the characters that the musician allowed for speech, and no more.
- The assistant cannot reach songs that were not chosen or create share links.
- It could still pass the chosen songs to other tools the musician connected to the same assistant. The connect page warns that what it reads leaves ClickCue.

## Limits, logs and cost

| Limit | Value |
| --- | --- |
| Requests per connected assistant | 60 a minute |
| Changes per draft | 200 |
| Request size | 256 KB |
| Waiting drafts per song | 1 for each connected assistant |
| Lifetime of a draft and of generated speech | 7 days. A draft renews the speech it uses. |
| Speech per connection | 5,000 characters |
| Texts per speech request | 1–20, up to 300 characters each |
| Batches needing new speech | `MCP_SPEECH_RATE_LIMIT` defaults to 6 per account per minute, separate from Studio’s IP limit |

A log entry has the tool, a result code and the duration. It never has titles, texts, IDs, addresses or tokens.

| Song | One `read_song` answer |
| --- | --- |
| 10 sections, 30 recorded cues | 12 KB |
| 40 sections, 200 recorded cues | 77 KB |

ClickCue pays no AI provider. The musician uses their own assistant and its plan. The integration adds no service, only requests and small rows in the account database, so it stays inside the [$5 review limit](accounts.md#options-compared). A thousand reads of a typical song transfer about 12 MB.

Check [Google’s current voice prices](https://cloud.google.com/text-to-speech/pricing) before enabling speech. At example rates of $4 and $30 per million characters, 5,000 billable characters cost $0.02 and $0.15 respectively. At those rates the default 200,000-character day costs $0.80 or $6 before free allowances, storage and transfer. Set provider quotas and billing alerts separately.

- **The count is taken before the request.** Calls at the same moment share what is left. A provider failure still counts because it may be billed. Retry the batch to request only missing recordings. A refusal before synthesis releases the connection reservation.
- **The daily limit matters more than the price.** `TTS_DAILY_CHAR_LIMIT` is 200,000 characters for all users together. One connection can use 2.5% of it. Studio and assistants use the same UTC day counter. Reconnecting renews the connection allowance. Configure the same `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on every API replica. The memory fallback limits only one process and resets on restart.

## Options compared

| Option | Assessment |
| --- | --- |
| **Remote MCP server that only drafts** | Chosen. Musicians keep the assistant they know, and ClickCue pays for no model. |
| MCP server that also applies changes | An approval inside the assistant depends on that app and can be switched off there. |
| Assistant built into Studio | ClickCue would pay for each request and hold another provider key. |
| Local MCP server for `.mcue` files | Needs an installation and cannot see which version is open. |
| Import a pasted arrangement | Needs no account. It could reuse the draft rules and the review screen later. |

Apps identify themselves with a [client ID metadata document](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), which is an address they control. [ChatGPT](https://developers.openai.com/apps-sdk/build/auth) and [Claude](https://claude.com/docs/connectors/building/authentication) both document support for it. Open registration stays off, because it would let anyone create database rows. The server answers the current protocol and the previous one.

## Connection API

The [NestJS module](../../apps/api/src/mcp/mcp.module.ts) uses the existing API database and web origin. [Local setup](../local-development.md#optional-mcp-discovery) requires accounts, `SYNC_ENABLED=true` and `MCP_ENABLED=true`. PR previews keep it disabled. [Private staging](release.md#private-staging) also requires an approved client that can reach the protected origin. Only the API imports Better Auth MCP and CIMD 1.7.32, the MCP server SDK 2.6.0 and Zod 4.6.7 at runtime. The official client is a test dependency.

| Route on the web origin | Purpose |
| --- | --- |
| `GET /.well-known/oauth-protected-resource/mcp` | Advertise the resource, issuer and scopes. |
| `GET /.well-known/oauth-authorization-server/account` and `GET /account/jwks` | Discover the OAuth server and public verification keys. |
| `GET /account/oauth2/authorize` | Verify client metadata and redirect to `/assistant/connect` for a fresh choice. |
| `POST /account/assistants/request` | Check the signed `oauth_query` with Better Auth before showing the name, domain and available permissions. No session is needed. |
| `POST /account/assistants/sign-in` | Verify that same query and start Google sign-in with a server-built return to the connect page. |
| `GET /account/oauth2/public-client` and `POST /account/oauth2/consent` | Look up the app and answer the signed request as the current account. |
| `POST /account/oauth2/token` | Exchange an authorization code with PKCE, using form encoding. No refresh or identity token. |
| `POST /account/assistants` | Replace this musician's choice for one client. Send `client`, up to 50 distinct synced project IDs in `songs` and optional `drafts` and `speech` booleans. Speech requires drafts. |
| `GET /account/assistants` and `POST /account/assistants/:id/delete` | List live connections or disconnect one. Send an empty JSON object for deletion. |
| `POST /mcp` | Use a bearer token. Both protocol versions offer `list_songs` and `read_song`. Only connections with draft permission get `propose_changes`. Anonymous requests receive a discovery challenge. |
| `GET /account/projects/:id/drafts` | The signed-in owner receives waiting drafts with `id`, `version`, `client`, `name`, `createdAt`, `changes` and optional `speech` keys. |
| `GET /account/projects/:id/drafts/:digest/speech/:offset` | The owner reads verified draft MP3s from offset zero, advancing by the number of returned clips. Each page contains up to 20 clips and 2 MiB of raw audio. |
| `POST /account/projects/:id/drafts/:digest/answer` | The owner sends `{}` with the reviewed draft ID in the path. Returns `{"success":true}` without applying changes. |

The signed request and sign-in endpoints require a same-origin JSON POST. The authenticated client lookup, consent, song list and connection controls require a session cookie and `X-ClickCue-Account`. The app must supply an HTTPS identity document. Web callbacks must use HTTPS on that same origin. The [CIMD transport](../../apps/api/src/mcp/provider.ts) validates DNS answers, pins the connection and refuses redirects. Open registration stays disabled.

Native clients such as OpenCode can use a [loopback redirect](https://www.rfc-editor.org/rfc/rfc8252#section-7.3). The [shared callback checks](../../apps/api/src/contracts/assistant-redirect.ts) allow HTTP only on literal `127.0.0.1` or `[::1]` with an explicit port and S256 PKCE. Better Auth matches the registered callback in the client document, allowing the port to vary between logins. The signed request fixes the port and path for approval or denial. The consent page identifies the client by its HTTPS domain and separately shows the local destination. Only approve a login you started on the same device.

The [connect page](../../apps/web/src/app/assistant/connect/page.tsx) starts with an empty selection. It shows the verified host separately from the app's own name. The API and browser check the return origin. The browser waits for the saved selection before forwarding an authorization code. Declining does not replace a previous grant. A new approval replaces the previous selection even for a still-valid token. The connect route rejects framing, search indexing and referrers. The service worker never substitutes Studio for it.

The dev launcher sets `STUDIO_MCP` for the web build. Other isolated builds also require `STUDIO_SYNC=true` and `ACCOUNT_API_ORIGIN`. The API advertises read access by default. `MCP_DRAFTS_ENABLED=true` enables draft permission when the client requests it. `MCP_SPEECH_ENABLED=true` additionally allows a separate speech choice with drafts. Generation also requires `GOOGLE_TTS_API_KEY`.

[Song reads](../../apps/api/src/contracts/song-view.ts) use stored clip durations for timing. They return arrangement data and only the calling client's waiting draft. Song text is untrusted. The server offers no tool to apply, share or delete a song.

The [draft migration](../../apps/api/prisma/migrations/20270103000000_assistant_drafts/migration.sql) stores one pending proposal per client and project. The [service](../../apps/api/src/mcp/draft.service.ts) validates 1–200 changes on a copy and locks the project before writing. It checks access, the answered digest and the current version again under that lock. An answer takes the same lock and removes only the reviewed digest. A retry of an answered proposal returns `answered` even if a replacement is waiting.

The [speech migration](../../apps/api/prisma/migrations/20270104000000_assistant_speech/migration.sql) adds project-scoped MP3s and their lengths. A short transaction locks the project, checks the live grant, claims missing keys for two minutes and reserves characters across all chosen songs. Only then does the [voice service](../../apps/api/src/tts/tts.service.ts) check shared counters and contact Google outside the transaction. A new proposal renews only its recordings for seven days. Project or account deletion cascades to the recordings. Studio verifies the MP3s and their hashes in memory. Acceptance saves them with the local song and answer receipt, then normal sync uploads the referenced clips.

Pending changes expire after seven days. An answer stores only the project ID, a digest of the project, client, version and changes, and a seven-day expiry. Repeating the same request does not extend either lifetime. Expired records are ignored immediately and removed by daily cleanup.

Every call verifies the token and checks the [stored grant](../../apps/api/src/mcp/connection.service.ts), live session, client status and surviving owned songs. The token and the musician's choice must both permit draft access. The grant lasts at most eight hours and ends earlier if the session expires. The [migration](../../apps/api/prisma/migrations/20270102000000_assistant_connections/migration.sql) adds the OAuth provider schema, signing keys, connections and song selections. All API replicas must use the same stable `AUTH_SECRET` to decrypt signing keys. Plan key rotation with a session and connection reset.

PostgreSQL counters limit requests to 120 per minute per address before authentication and 60 per minute per account and client after verification. They use separate keyed digests. Keep the API behind an ingress that replaces untrusted forwarding headers. Never log OAuth queries, credentials, bodies or song data. [Daily cleanup](accounts.md#account-endpoints-and-cleanup) runs even when MCP is disabled.

## Turning on assistants later

1. Complete the [sync steps](sync.md#turning-on-sync-later).
2. Verify discovery and callback handling through the deployed HTTPS origin. Keep `/assistant/connect` out of frames, search indexes, referrers and the offline Studio fallback.
3. Review the bilingual account notice and check disconnect and re-consent on real clients.
4. Test Studio review, undo and conflict recovery on real devices. Verify pending drafts and answers expire on the deployed database.
5. Verify shared voice counters, costs and daily cleanup. Accept a spoken cue, sync it to a second device and play it offline.
6. Verify the address limits, logging, expiry, revocation and rollback on the target service.

Listing ClickCue in the directory of an assistant is a separate decision.

## Turning it off

To stop new assistant speech only, set `MCP_SPEECH_ENABLED=false` and restart the API. Proposals, existing recordings and Studio voice remain available.

To disable all assistant access, set `MCP_ENABLED=false` and restart the API. Discovery, authorization and calls return 404. This suspends access without deleting existing grants. Re-enabling the switch restores access to grants that are still valid. To revoke a connection permanently, disconnect it. Keep the additive tables and scheduled cleanup across rollback. Song sync, snapshot links and local playback have independent switches or operate locally.

## Evidence

[API tests](../../apps/api/tests/mcp.test.ts) cover disabled routes, trusted origins, validation and authentication boundaries. [PostgreSQL tests](../../apps/api/tests/mcp.integration.ts) exercise the official client with protocol revisions 2026-07-28 and 2025-11-25, controlled metadata, two accounts, two clients, concurrent limits, redacted errors, expiry and revocation across API replicas.

[Consent tests](../../apps/api/tests/assistantConsent.integration.ts) exercise verified sign-in and read-only discovery. [Browser tests](../../apps/web/e2e/assistants.spec.ts) check the two languages, keyboard and phone layouts, permission changes, rejection, failed saves and disconnect.

[Speech tests](../../apps/api/tests/speech.integration.ts) exercise concurrent grants, provider failures, reuse, timing, expiry and owner access. [Voice counter tests](../../apps/api/tests/tts.service.test.ts) cover the shared daily budget in memory and with mocked Redis. The [two-device test](../../apps/web/e2e/speech.spec.ts) checks sync and offline Web Audio playback.

[Studio tests](../../apps/web/tests/draftReview.test.ts) cover a read-only preview, cue timing, audio preservation on undo and unsafe versions. [Browser tests](../../apps/web/e2e/drafts.spec.ts) cover keyboard, touch, another tab, a replaced draft and offline acceptance with and without a conflict.

### Prototype evidence

[Draft tests](../../apps/prototype/tests/draft.test.ts) cover every change, each kind of error, the largest accepted values and one-step undo with Studio's own history. [Permission tests](../../apps/prototype/tests/assistants.test.ts) use the official MCP client with both protocol versions. They cover two accounts and two assistants, each way to end access, refused registration, the request limit, private data in answers, logs and console output, and the integration turned off. [Storage tests](../../apps/prototype/tests/drafts.test.ts) cover repeated, replaced, malformed, late and expired drafts, and answers that arrive while a request is running. [Speech tests](../../apps/prototype/tests/speech.test.ts) cover lengths, end positions across tempo changes, the permission, the character limit with calls at the same moment, a failing voice service, expiry, and a draft whose speech reaches a second device without another request. [Review tests](../../apps/prototype/tests/draftReview.test.ts) cover preview, accept, undo, an outage and changes from another device. [Browser tests](../../apps/prototype/e2e/assistant.spec.ts) use the production Studio. They compare all stored data before and after a preview and check that it only reads. They accept, undo and reject drafts, play an accepted cue with generated speech offline and use the screens by keyboard, at phone width, in both languages and with an accessibility scan. See [how to run them](../testing.md#cloud-prototype). Connecting, repeated and replaced drafts, expiry, the request and character limits and sign-out also passed on PostgreSQL through PGlite in a throwaway script.

**Not tested.** Real assistant apps, real voices for generated speech, a hosted database, the network check of `@better-auth/cimd/node`, physical phones, Safari and Firefox, screen readers, and how well an assistant writes drafts. The screens are separate pages, because Studio has no entry for them yet. Two requests for the same new text at the same moment can both be charged. Both count against the limit. Taking turns relies on a row lock, which was not tested over separate PostgreSQL connections.
