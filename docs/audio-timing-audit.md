# Playback timing and recovery audit

[Issue #19](https://github.com/reskimulud/clickcue/issues/19) covers the scheduling calls made by the Web Audio engine and the lifetime of a playback run.

## Reproduce the measurement

Use Node 26.15.1 and `npm ci` at the repository root. Commit `01a3663` adds the measurement harness to the engine from `f9b6085`. Run the same command there and on the updated branch.

```sh
cd apps/web
node --import tsx --test tests/audioTiming.test.ts
```

The [clock fixture](../apps/web/tests/audioClock.ts) advances audio time in 25 ms steps. It records arguments to oscillator and buffer source starts. The [score](../apps/web/tests/audioTiming.test.ts) calculates expected timestamps independently of the production timeline. Its 40 sections last 2,458.65 seconds in total. Each group of four 32-bar sections changes from 120 BPM in 4/4 to 97 BPM in 4/4, then 97 BPM in 3/4 and 133 BPM in 6/8. Subdivisions alternate. A rendered cue lands on every section boundary, including the first beat.

The engine schedules a 120 ms lead and an optional bar of count-in. For a score event, add the time from the requested start to the event to the first downbeat's audio time. Reference offsets of +75 and −2 seconds exercise delayed starts and mid-buffer seeks. A third reference at −130 seconds has already finished. The test checks the in-buffer offsets, event counts, every timestamp in order and a single natural end.

## Scheduled timestamps

The pass threshold is 1 ms of absolute error per start with a normally serviced clock. It leaves room for floating-point arithmetic while catching even a single 5 ms late-event correction. No expected events were lost or duplicated. Values below are maximum absolute errors across each run, rounded to three significant figures in milliseconds.

| Start | Clicks / cues / references | Click before → after | Cue before → after | Reference before → after |
| --- | --- | --- | --- | --- |
| Full song with count-in | 7,684 / 40 / 2 | 4.55e-10 → 4.55e-10 | 0 → 0 | 0 → 0 |
| Live jump to 64 s with count-in | 7,428 / 39 / 2 | 4.55e-10 → 4.55e-10 | 2.66e-12 → 2.66e-12 | 3.55e-12 → 3.55e-12 |
| Editor seek to 64.4 s | 7,423 / 38 / 2 | 4.55e-10 → 4.55e-10 | 2.27e-10 → 2.27e-10 | 5.33e-12 → 5.33e-12 |

The separate stall test withholds all ticks until 700 ms. The 620 ms click falls outside the initial 150 ms lookahead. The scheduler applies its 5 ms safety margin and requests 705 ms, **85 ms late** both before and after the change. The following click remains at 1,120 ms. Long main-thread stalls can still cause late audio. The normal-clock tolerance does not apply to that case.

## Editor rehearsal

The [loop test](../apps/web/tests/loop.test.ts) starts at 1.5 s in 120 BPM 4/4 and ends two beats into 97 BPM 6/8. With default mix, no mute and no count-in, each of 100 passes schedules three clicks, two cues and two references (offsets −0.5 and +1.75 s). The cue at A sounds once and the cue at B stays silent. The maximum simulated start error was 1.42 × 10⁻¹¹ ms against the same 1 ms threshold. Ordinary playback retained its pre-loop worst click error of 4.55 × 10⁻¹⁰ ms. These measurements cover scheduled times only.

## Cancellation and recovery

Run these from the repository root after installing the [test prerequisites](testing.md).

```sh
npm test -w @clickcue/web
npm run build
npm run test:e2e -- --project=chromium --project=mobile playback.spec.ts playback-recovery.spec.ts reference-audio.spec.ts offline.spec.ts navigation.spec.ts
```

The initial eight lifecycle assertions exposed six failures on the old engine. Late successes could close the same context twice, late failures could evict a newer reference buffer, and corrupt voice audio was silently skipped. The updated tests cover those paths, stale timer callbacks, count-in interruption, deferred decoding, rejected or stalled resume, changed playback requests and temporary click-only recovery. The Studio tests also inspect the graph after a late success or rejection and check localized actions. They use the bundled demo and synthetic invalid data. No voice request is required.

## Local regression results

The local run used Node 26.15.1 on Debian 13. The Playwright browser download returned HTTP 403, so Chromium checks used the installed Chromium 156.0.8078.79 via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`. The pinned browser matrix still needs CI verification.

| Command | Result |
| --- | --- |
| `npm run check` | Passed, 71 web and 16 API tests, zero lint warnings and zero production audit findings |
| `npm run test:coverage` | 92.94% web library lines and 88.01% API source lines |
| `npm run build` | Both workspaces passed |
| `npm run test:e2e -- --project=chromium --project=mobile` | 45 passed, including 14 playback recovery cases |
| `npm run test:a11y` and `npm run test:visual` | 4 accessibility and 6 layout cases passed on separate reruns, with unchanged screenshot baselines |

## Limits and device checks

Recorded starts measure scheduler arithmetic. The fixture does not render audio or measure device latency. Browser tests use Chromium desktop and mobile emulation. Run Firefox, WebKit and mobile WebKit in the extended suite before claiming coverage on those engines. Browsers differ in which state changes they report. A browser that freezes scripts or changes the output route without reporting an interruption can delay or prevent detection.

On a real desktop interface, iPad/iPhone and Android device, listen across tempo and meter changes. Interrupt during startup, count-in and playback with a call or another audio app. Lock and unlock the device and return from the background. Check for silence after an interruption, correct recovery position, one count-in on request, and no surprise restart. Record browser, device, output route and any loopback latency separately. These physical checks remain outstanding.
