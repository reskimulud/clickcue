# Live Mode preflight and recovery

Run this check with the browser, project, interface and monitor mix you plan to use on stage. Save a fresh `.mcue` backup before testing offline. Keep the original reference files on the device.

## Before the first song

1. In **Live Mode**, open **Preflight check**. **Stopped** describes the transport. An unverified check needs a test. The summary remains visible when you collapse the panel.
2. Choose **Check audio**. This silently opens a temporary audio context and checks rendered cues and connected files across the song. **Check again** repeats the check. Stop a check with **Stop check** or Escape. Starting playback takes priority.
3. Lower your monitor volume. **Sound check** sends three short pulses through the click level, first left, then right, then both. Confirm what you hear at the mixer and in your monitors. A successful browser check cannot confirm audible output, channel routing or hardware latency.
4. Choose **Prepare offline** while connected. Look at **Reopen offline** and expand **Local diagnostics** to see the Studio assets, autosave and stored audio separately.
5. Rehearse with the network disabled. Reload Studio, verify the project and play a section with a voice cue and a local track. The browser may ask you to reconnect local files after a reload.
6. Optionally select **Keep screen awake**. Check the status when returning to the app. If the request fails or the browser lacks support, adjust device sleep settings before playing.

## What each row means

| Check | Evidence | Recovery |
| --- | --- | --- |
| Audio output | The browser can run a Web Audio context. The test context closes after the check. | Verify your output device and use a fresh gesture to try again. |
| Voice cues | The count describes available rendered clips for cues with content. Blank placeholders are ignored. | **Go to Editor** selects the first affected cue. Choose **Generate** for missing speech. For a failed decode, **Render again online** explicitly requests fresh speech, bypassing the cached copy. |
| Local tracks | The count describes connected references. The file picker and restore path match fingerprints. | Choose **Connect file** or **Change file**. Select the correct local file, then repeat the check. |
| Audio decoding | The check uses the playback decoder and reuses valid buffers. A failed decode can indicate corruption or unsupported media. | Fix the indicated item, check again and repeat for any other failures. A timed-out check may have only partial results. |
| Reopen offline | The controlling worker checks cached Studio HTML and its declared scripts and styles. Studio compares the autosave and stored cue audio with the open project. | Save a backup. Reconnect, reload online and prepare again. Reopen a known good backup if the browser lost saved clips. Check local storage permissions and free space. |

A song with missing speech can reopen with those cues still silent. Verify the voice, file and decoding rows separately. Installing a PWA or seeing a network indicator alone cannot guarantee recovery. Browsers can evict cached data, revoke permissions or interrupt audio without warning. A missing shell or asset can show bilingual recovery steps if the service worker still controls Studio. With no worker installed, the browser can show its own offline page.

## During a rehearsal

- **Rehearse with click only** deliberately skips voice and backing tracks, including section jumps. The click must be unmuted with positive gain. **Stop** and then **Start** returns to the full mix. A disconnected track does not block rehearsal.
- If playback is interrupted, check your output, then choose **Restart this section** or **Try again**. Live Mode restarts the last reported section with the selected count-in. An interrupted click-only run remains click-only on retry. Returning to the page or restoring network access never starts playback.
- Screen Wake Lock is optional. The app releases it on exit, drops it when hidden and requests it again on return only while the option is enabled. The operating system may release it independently. A wake lock cannot guarantee uninterrupted audio.
- Diagnostics stay in this session. The checks do not request speech synthesis, upload recordings or store reference audio in the offline shell. The portable project format remains version 1.

## Verification

See the [testing guide](testing.md) for production browser setup. Run the following from the repository root.

```sh
npm run build
npm run test:e2e -- --project=chromium preflight.spec.ts wake-lock.spec.ts offline.spec.ts playback-recovery.spec.ts
npm run test:a11y
npm run test:visual
npm run benchmark:audio
```

Use an isolated browser profile and the bundled demo. The [offline scenarios](../apps/web/e2e/offline.spec.ts) deliberately remove cached data in that disposable profile. [Wake lock tests](../apps/web/e2e/wake-lock.spec.ts) simulate visibility, denial, missing APIs and late grants. [Preflight tests](../apps/web/e2e/preflight.spec.ts) exercise keyboard and touch, both languages, focus, playback cancellation and deliberate repair with mocked speech.

On real devices, verify the three pulse positions, wake and sleep transitions, calls during playback, lock and unlock, audio routing and offline reload. With a screen reader, verify announcements after each check, the focused repair action and the absence of repeated beat announcements. Automated accessibility scans and software audio clocks cover only part of this checklist.

### Local verification for [issue #21](https://github.com/reskimulud/clickcue/issues/21)

Node 26.15.1 and system Chromium 156.0.8078.79 on Linux ran the production build. The browser results include desktop and mobile emulation.

| Check | Observed result |
| --- | --- |
| `npm run check` and `npm run test:coverage` | 90 web and 16 API tests passed. Line coverage was 92.46% for web libraries and 88.30% for API sources. |
| `npm run build` | Both workspaces built successfully. |
| `npm run test:e2e -- --project=chromium --project=mobile` | 62 passed, including recovery after a missing stylesheet, missing saved speech, interruption during click-only rehearsal and a late decode after project replacement. |
| `npm run test:a11y` and `npm run test:visual` | Separate reruns passed six cases each. The three Live Mode screenshots changed to cover the new controls and mobile layout. |
| `npm run benchmark:audio` | All ten scenarios completed. At 32 tracks the median cold start was 304.0 ms and warm replay was 6.9 ms. The forced collection probe saw zero retained buffers after New. |

The [multitrack benchmark](audio-performance-audit.md) exercises Editor playback. Its short trials vary with machine load. The four long tracks started in 356.2 ms at the median, up from 319.4 ms in the earlier run. These measurements do not establish a change in physical latency. Firefox, WebKit, real screen readers and hardware checks were unavailable for this local run.
