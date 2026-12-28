# Shared song links

Design decision for [#38](https://github.com/reskimulud/clickcue/issues/38), part of [phase 6](https://github.com/reskimulud/clickcue/issues/35). It builds on the [account](accounts.md) and [sync](sync.md) designs. Prices were checked on 27 December 2026.

## Decision

**Approach.** The owner of a synced song creates a secret link to one stored version. Anyone with the link can read that version without an account and save a copy of their own. A link ends on its date or when the owner revokes it.

**Activation is deferred.** Studio has no share button yet. Shipping one needs its own issue, after sign-in and sync.

The [prototype](../../apps/prototype/src/sharing.ts) contains the server rules, the [owner's dialog](../../apps/prototype/src/share/ShareDialog.tsx) and the [shared page](../../apps/prototype/src/share/SharedSong.tsx). It is never deployed.

## Rules

1. Nothing is shared until the owner has seen the preview and created a link.
2. A link always shows the same version. Later edits need a new link.
3. The shared page is read-only. Opening it changes nothing on the device.
4. A copy is a new song. Edits to it never reach the original, and later edits to the original never reach the copy.
5. Reference recordings are never included.
6. Ending a link stops it from opening. It cannot take back a saved copy.
7. The `.mcue` file still works without an account or a link.

## Data flow

```mermaid
flowchart LR
  subgraph Owner["Owner's browser"]
    Dialog["Preview and share dialog"]
  end
  subgraph APIService["NestJS API via the web origin"]
    Shares["/account/projects/:id/shares"]
    Read["/account/shared"]
  end
  DB[("PostgreSQL<br/>version · cue audio · link fingerprint")]
  subgraph Recipient["Recipient's browser"]
    Page["/shared#code<br/>read-only page"]
    Local[("clickcue<br/>open song · cue audio")]
    File[".mcue file"]
  end
  Dialog -- "session of the owner" --> Shares
  Shares --> DB
  Dialog -. "link, sent by the owner" .-> Page
  Page -- "code in a header" --> Read
  Read --> DB
  Page -- "open a copy" --> Local
  Page -- "save" --> File
```

## What a link shows

| Shown | Never shown |
| --- | --- |
| Title, sections, tempo and meter | Reference recordings and waveforms |
| Text, position and MP3 audio of each cue | File handles and folders |
| Voice, volume and timing settings | The owner's email, account or sign-in |
| Name, size and fingerprint of each reference file | Project ID, other versions and other links |

These are the fields that [sync stores](sync.md#what-is-sent). Sharing adds none. The dialog shows the preview from the stored version, with the same component as the shared page.

A reference file name can reveal an unreleased title. The preview lists every name before the link exists.

## Access

| | Owner | Anyone with the link | Anyone else |
| --- | --- | --- | --- |
| Create, list and revoke links | Yes | No | No |
| Read the shared version and its cue audio | Yes | Until the link ends | No |
| Read other versions | Yes | No | No |
| Change the original | Yes | No | No |

- **The link is the key.** Recipients can forward it, and it stays in their chat and browser history. Signing in adds and removes nothing.
- **The code is hard to guess and is not stored.** It has 32 random characters. The database keeps only its SHA-256 fingerprint, so a leaked table opens nothing and nobody can show the link again.
- **The code stays out of logs.** It follows `#`, which browsers do not send. The page passes it in the `X-ClickCue-Share` header, and answers are not cached.
- **Ended links reveal nothing.** Wrong, expired and revoked links get the same answer.

## Links and versions

- A link works for 7, 30 or 90 days. The default is 30. A song can have 20 active links.
- Open edits are sent before the preview, so the owner shares what is on the screen. A conflict must be settled first.
- A shared version and its audio stay stored until the link ends, also beyond the [50 newest versions](sync.md#deletion-and-retention).
- A copy gets a new song ID. The owner can open their own link without replacing the original in the cloud. A recipient who turns on sync gets a separate project.

## Ending a link

| Event | Link | Saved copies |
| --- | --- | --- |
| Revoke | Stops at once | Stay |
| Its date passes | Stops at that moment | Stay |
| Delete the cloud copy or the account | Stops at once | Stay |
| Turn off sync or sign out | **Keeps working** | Stay |
| Edit the song | Still shows the shared version | Stay unchanged |

If a link ends while a copy is downloading, the copy is not saved and the recipient's open song stays as it was. The dialog says that saved copies stay, both before a link is created and after one is revoked. It also says that links outlive sign-out.

A backup restore can bring back a revoked link. Replay revocations together with the [deletions](accounts.md#data-map).

## Reference files and recovery

| Situation | What to do |
| --- | --- |
| Copy opened without recordings | Click and cues play at once. Connect your own copy of each listed file. Studio recognizes it by its fingerprint, also under another name. |
| Link lost by the owner | Revoke it and create a new one. |
| Link ended | Ask the sender for a new one. A saved copy or `.mcue` file still opens. |
| Copy opened in the wrong browser | Save the `.mcue` file and open it in the other one. On an iPhone, Safari and the installed app [do not share storage](https://bugs.webkit.org/show_bug.cgi?id=181849). |
| Owner can no longer sign in | Links cannot be revoked and end within 90 days. |

Studio holds one song per browser. The shared page names the song that a copy would replace and offers to save it as `.mcue` first. Until it has read that song, only the `.mcue` file of the copy is available. If reading fails, the page says so and offers to try again.

## Link or team workspace

| | Shared link | Team workspace, deferred in [#39](https://github.com/reskimulud/clickcue/issues/39) |
| --- | --- | --- |
| Shows | One fixed version | The current song |
| For | Anyone with the link | Named members with accounts |
| Editing | Each person edits their own copy | Members edit the same song |
| Later changes | Never arrive | Reach every member |

## Limits and cost

| Song | Read the page | Save a copy | Requests for a copy |
| --- | --- | --- | --- |
| 10 sections, 30 cues | 10 KB | 0.3 MB more | 30 |
| 40 sections, 200 cues | 63 KB | 2.1 MB more | 200 |

These sizes were measured without compression and with 8 KB of audio per cue. The 5 GB of monthly traffic in [Neon's free plan](https://neon.com/pricing) covers about 15,000 typical or 2,250 large copies. A copy skips audio that the browser already has.

Links add no service. The [$5 review limit](accounts.md#options-compared) covers accounts, sync and sharing together. Unlike sync, a link can be opened by people without an account, so activation needs a request limit.

## Options compared

| Option | Assessment |
| --- | --- |
| **Secret link to one version** | Chosen. A band member needs no account, and the owner knows exactly what was shared. |
| `.mcue` file | Works today and stays. It cannot expire or be revoked. |
| Link for one email address | Recipients need an account and we need an email service. They can still pass on a copy. Deferred with teams in [#39](https://github.com/reskimulud/clickcue/issues/39). |
| Link that follows the song | Shares unfinished edits and can change a song before a show. This is what a workspace is for. |
| Password on the link | A second secret that usually travels through the same chat. |

## Turning on sharing later

1. Complete the [sync steps](sync.md#turning-on-sync-later).
2. Move the sharing UI and client into the web app, its texts into `content/i18n` and storage and link endpoints into NestJS.
3. Serve `/shared` as a static route with `noindex` and the `no-referrer` policy.
4. Add a share button to Studio for synced songs. It opens the dialog.
5. Exclude `/shared` from the page fallback in `sw.js`. Offline, it would open Studio at that address.
6. Limit requests per address and per link. Count shared versions toward the storage limit of the account.
7. Delete expired links and the versions they kept daily. The prototype waits until the owner saves the song again.
8. Describe links in the privacy notice and add a contact for reports about shared songs.
9. Add a server setting that turns links off on its own.
10. Decide what happens when Studio is open in another tab. Its next autosave replaces the copy, as with two Studio tabs today.
11. Port the tests, then repeat them on phones against the deployed service.

## Rollback

Turn off the server setting. Links then report that ClickCue cannot be reached. Saved copies, `.mcue` files, local songs and sync keep working. To remove the feature, delete the `share` table and its exception in the version cleanup.

## Evidence

[Server tests](../../apps/prototype/tests/shares.test.ts) cover each row of the access table, expiry, revocation, deletion, limits and retention. [Engine tests](../../apps/prototype/tests/sharing.test.ts) cover the preview, copies by the owner and by another account, links that end during a download, outages and outdated apps. [Browser tests](../../apps/prototype/e2e/sharing.spec.ts) use the production Studio. They compare the preview with the shared page, then open a copy without an account, reconnect a recording, play and edit offline and check that the original did not change. They also open revoked, expired and wrong links, hold back and break the storage of the receiving device, save both `.mcue` files and use the dialog and page by keyboard, at phone width, in both languages and with an accessibility scan. See [how to run them](../testing.md#cloud-prototype). Retention, expiry, revocation and deletion also passed on PostgreSQL through PGlite in a throwaway script.

**Not tested.** Physical phones, Safari and Firefox, screen readers, a hosted database, request limits and two devices that create links at the same moment, which can exceed the limit of 20. The dialog is opened by a script, because Studio has no button for it yet.
