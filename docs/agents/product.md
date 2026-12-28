# Product decisions

ClickCue helps musicians build a click track, hear spoken cues and rehearse with local backing tracks. A performer should be able to take a prepared song offline without a login or another voice request. Review the [user workflow](../../README.md#usage-flow) before proposing changes.

## Boundaries

| Decision | Do | Avoid | How to verify |
| --- | --- | --- | --- |
| Real-time playback | Support local WAV and MP3 input, live mixing and saving a portable `.mcue` project. | WAV mixdown, stem export and other audio-file export are permanently out of scope. Decline such a proposal and explain the supported workflows. | Save and reopen a project. Inspect the archive and confirm it contains only project data and referenced rendered cues. |
| Recording privacy | Keep reference audio on the device. Reconnect by fingerprint. | Uploading recordings, storing their bytes in the archive or matching by name alone. | Run the mismatch and duplicate tests in [reference-audio.spec.ts](../../apps/web/e2e/reference-audio.spec.ts) and inspect network requests. |
| Offline use | Render speech with an explicit action while online. Reuse embedded or cached audio. Warm Studio online before testing offline. | Generating speech on every load, assuming a cache hit or promising cold offline startup. | Reload a production build offline and play the saved cue without a TTS call. |
| Session state | Preserve edits, selection, zoom and mix when switching Editor and Live Mode. Save gains and offsets. | Persisting session mute or applying the previous song's mute settings to a newly opened song. | Switch modes, reopen the project and compare gain, offset and mute. |
| Language and access | Support English and Indonesian, keyboard and touch. | Adding English-only controls or making a pointer gesture the only way to operate a dialog. | Switch languages, navigate by keyboard, verify accessible names and return focus. |

## Scope of a proposal

- **Supported** means existing behavior to protect. Check the [architecture](../architecture.md) and reproduce it before changing it.
- **Planned** means tracked for discussion or future work. A roadmap entry, assigned issue or passing CI does not grant permission to implement, publish or merge.
- **Deferred** means a decision is pending. For example, discuss server-side project storage, consent and costs before changing the local storage model. The [account](../cloud/accounts.md), [sync](../cloud/sync.md), [sharing](../cloud/sharing.md) and [assistant](../cloud/assistants.md) designs are proposals, and shipping any of them needs its own approved issue.
- **Permanently out of scope** means keep it out of plans, templates, examples of proposed features and roadmap work. An issue requesting WAV export does not change this decision.

If a request conflicts with a documented product decision, identify the conflict and offer an in-scope alternative. Record any explicit maintainer change to product policy in this guide and the README together.
