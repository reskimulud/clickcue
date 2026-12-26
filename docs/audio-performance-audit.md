# Multitrack playback performance

[Issue #20](https://github.com/reskimulud/clickcue/issues/20) follows the [timing and recovery audit](audio-timing-audit.md). With 32 ten-second stereo references, the median wait from Play to initial scheduling fell from **874.1 to 319.2 ms**. Replaying the same files took 6.9 ms. The trade-off was slower completion of all 32 waveforms, from 347.8 to 452.5 ms. These measurements describe one browser and machine.

## Reproduce

Use Node 26.15.1. Run these commands from the root of each clean checkout. The baseline is `fbe016f`, which adds the harness to `86682ad` without changing the app. The updated build is `fe5f1c8`. Use the same browser, viewport and machine for both runs. Keep port 3177 free.

```sh
npm ci
npx playwright install --with-deps --no-shell chromium
npm run build
npm run benchmark:audio
```

To select a subset or use an existing full Chromium executable, run the following after building.

```sh
npm run benchmark:audio -- -g 'stereo-16|stereo-32|limited'
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run benchmark:audio
```

The [standalone suite](../apps/web/benchmarks/audio.spec.ts) runs one worker outside CI. It prints JSON lines prefixed with `device`, `result` and `released`. Keep the browser version, machine limits and any skipped or failed cases with the results. Timings vary with host load. Avoid other demanding tasks during the run.

- **Run environment.** Debian 13, AMD EPYC 9V74, four CPUs available, 16 GiB container memory limit, headless system Chromium 156.0.8078.79, 1440 × 900, 44.1 kHz output. The recorded runs used the executable override above.
- **Inputs.** [Synthetic fixtures](../apps/web/benchmarks/fixtures.ts) write distinct 16-bit WAV pulses to the browser's origin-private file system. Studio restores file handles and verifies fingerprints from a disposable IndexedDB project. No personal recordings, network TTS or embedded reference data are needed.
- **Limits.** Before generating files, skip counts above 32 or a single estimated float PCM set over 256 MiB (32 MiB for `limited`). Multiply tracks × maximum seconds × channels × 4 bytes × the highest of input, output and 44,100 Hz. Encoded files, temporary copies, simultaneous decoders and browser overhead can push actual memory higher. Start with a small subset on constrained devices. Stop on resource pressure. Each case times out at 120 s, with a 15 s startup wait. A timeout is a failed sample. All ten cases completed here.
- **Matrix.** `stereo-N` uses N ten-second stereo files at 48 kHz. `mono` and `stereo-44` use eight ten-second files at 44.1 kHz. `long` uses four 60-second stereo files at 48 kHz. `mixed` alternates 10 and 5 seconds across eight stereo files at 48 kHz. `limited` uses eight 5-second mono files at 44.1 kHz with Chromium's 4× CPU slowdown. The smaller budget limits fixture generation. The browser still has the host's memory allowance.
- **Trials.** Cold means a new Studio document with an empty playback cache, three times per case. OS and browser file caches can stay warm. Wait for all waveforms except in `overlap`, which requests Play as soon as 16 standard tracks appear. Replay five times in the last document, stopping between trials. Finally replace one file with a one-second 8 kHz mono pulse, seek near zero and play once.
- **Timing.** The [probe](../apps/web/benchmarks/probe.ts) measures Play click capture to installation of the 25 ms refill timer after scheduling the first batch. It also records the first buffer source start call. These measurements exclude time spent waiting for the scheduled 120 ms lead, hardware output and audible onset. Editor playback has no count-in here. Revisit the probe if the scheduling mechanism changes.

## Startup results

Values are milliseconds before → after. Cold and warm columns show the median and the maximum observed in parentheses. Partial is a single observation. Each cold trial decoded one playback buffer per file, every warm trial decoded zero and every partial trial decoded one. The suite verified one scheduled reference source per track on every play.

| Case | Cold | Warm | Partial |
| --- | --- | --- | --- |
| stereo-1 | 60.3 (60.5) → 53.8 (59.8) | 3.5 (3.9) → 3.8 (4.3) | 17.3 → 12.0 |
| stereo-8 | 211.8 (241.8) → 124.2 (134.9) | 4.2 (4.4) → 4.7 (14.5) | 9.8 → 38.8 |
| stereo-16 | 382.4 (427.8) → 194.3 (195.0) | 5.6 (6.6) → 7.3 (9.3) | 15.1 → 16.9 |
| stereo-32 | 874.1 (1140.9) → 319.2 (337.3) | 8.8 (34.7) → 6.9 (8.1) | 16.3 → 17.2 |
| mono | 92.3 (229.4) → 47.4 (48.2) | 5.3 (6.3) → 4.5 (5.2) | 13.9 → 17.8 |
| stereo-44 | 135.8 (217.2) → 83.8 (113.5) | 4.5 (5.3) → 4.5 (28.6) | 16.6 → 21.8 |
| long | 509.8 (534.6) → 319.4 (351.5) | 4.0 (4.4) → 4.1 (5.7) | 25.8 → 12.7 |
| mixed | 154.5 (163.0) → 77.6 (81.0) | 4.2 (4.8) → 4.1 (5.4) | 15.9 → 14.7 |
| limited | 235.9 (324.4) → 162.5 (359.9) | 21.9 (27.2) → 19.8 (21.5) | 44.1 → 61.6 |
| overlap | 451.6 (461.3) → 248.8 (255.8) | 6.1 (8.1) → 6.0 (7.2) | 14.7 → 17.0 |

Cold medians improved by 49% at 16 tracks and 63% at 32. The constrained case improved by 31% at the median while its slowest start rose to 359.9 ms. Warm and partial results vary, including slower partial starts at eight tracks. The small samples cannot establish tail latency. In `overlap`, Play preceded the last waveform in zero of three baseline trials and all three updated trials. This case checks early interaction under different workloads. It cannot isolate the cost of simultaneous decoding.

## Waveforms, frames and buffer lifetime

The table reports medians across cold trials. Wave time spans the first offline decode through the last waveform canvas appearing in the DOM. It excludes earlier restoration and file reads. Peak counts simultaneous offline decodes. Reads/s counts analyser calls divided by the full interval from Play until sampling, about 650 ms after scheduling and waveform completion. The frame column is the median of each trial's p95 animation frame interval. A large gap can fall outside p95 in these short traces. The median number of observed long tasks was zero throughout except for one in both constrained runs.

| Case | Wave ms | Wave peak | Reads/s | Frame p95 ms | PCM MiB after Stop, both builds | Buffers after New |
| --- | --- | --- | --- | --- | --- | --- |
| stereo-1 | 50.2 → 45.1 | 1 → 1 | 223 → 112 | 16.7 → 16.7 | 3.36 | 1 → 0 |
| stereo-8 | 79.4 → 127.9 | 8 → 4 | 498 → 159 | 16.7 → 16.7 | 26.92 | 8 → 0 |
| stereo-16 | 181.5 → 220.0 | 16 → 4 | 724 → 156 | 16.7 → 16.8 | 53.83 | 16 → 0 |
| stereo-32 | 347.8 → 452.5 | 32 → 4 | 908 → 150 | 16.8 → 16.7 | 107.67 | 32 → 0 |
| mono | 48.2 → 49.2 | 8 → 4 | 584 → 174 | 16.8 → 16.7 | 13.46 | 8 → 0 |
| stereo-44 | 61.9 → 75.5 | 8 → 4 | 548 → 165 | 16.7 → 16.7 | 26.92 | 8 → 0 |
| long | 283.6 → 330.4 | 4 → 2 | 240 → 123 | 16.8 → 16.7 | 80.75 | 4 → 0 |
| mixed | 83.8 → 101.8 | 8 → 4 | 538 → 167 | 16.8 → 16.8 | 20.19 | 8 → 0 |
| limited | 65.0 → 158.3 | 8 → 4 | 460 → 121 | 33.3 → 33.3 | 6.73 | 8 → 0 |
| overlap | 217.2 → 461.5 | 16 → 4 | 680 → 151 | 16.7 → 16.8 | 53.83 | 16 → 0 |

The probe keeps weak references to decoded buffers and requests garbage collection via the Chromium DevTools Protocol after Stop and again 200 ms after New. After Stop, one reusable buffer per connected file remained in both builds. Estimate PCM as the sum of frames × channels × 4 bytes for live buffers. The median reported JavaScript heap at 32 tracks was 5.71 → 5.78 MiB. PCM can live outside this heap.

The last column is a single check per case after the partial replacement and New. At 32 tracks the shorter replacement reduced the baseline retained set to 104.47 MiB. No sampled buffer survived that check in the updated build. A surviving wrapper at one collection does not prove a permanent leak. The probe cannot measure native peak memory or exactly when a browser returns memory to the OS.

## Decisions from the measurements

1. **Decode independent references concurrently.** At 32 tracks, sequential playback decoding consumed a median 707.8 ms inside the browser decoder alone. Compare the following cold medians with the original waveform and meter paths. For the two-slot trial, use the playback changes in `8f0f564` with the small-file limit in [decodeLimit](../apps/web/src/lib/decodeQueue.ts) set to two. Four was the fastest tested option. Summed decode times can exceed elapsed time once calls overlap.

   | Case | Serial baseline | Two slots | Four slots |
   | --- | --- | --- | --- |
   | stereo-16 | 382.4 | 371.8 | 187.3 |
   | stereo-32 | 874.1 | 484.3 | 321.0 |
   | limited | 235.9 | 146.3 | 143.7 |

2. **Limit outstanding work.** Playback and [waveforms](../apps/web/src/lib/waveformQueue.ts) each allow four jobs, reduced to two if any connected file exceeds 8 MiB encoded. This heuristic reduces simultaneous reads for long inputs. Compressed size alone cannot predict decoded memory. Fingerprint restoration has its own four-read limit. New waveform work pauses during startup. Already running browser decodes can finish, including those from cancelled runs. The limits apply per queue.
3. **Keep playback and waveform lifetimes separate.** Playback needs the output context's sample rate. Waveforms decode offline at 44.1 kHz and keep 700 peak values and duration per file. Sharing all decoded waveform data would retain PCM even before Play. Reuse playback buffers by input object identity, prune removed files and release the old engine on project reset. Discard obsolete reads, late waveform results and cancelled playback results. Disconnect sources when they end or the run stops.
4. **Reduce meter reads.** One animation loop targets 30 updates/s with elapsed-time decay. Skip offscreen reference meters when IntersectionObserver is available and avoid redundant style writes. At 32 tracks the measured read rate fell 83%. The frame samples show little change. The Web Audio clock, lookahead, gain and mute paths remain independent of display updates.

## Regression evidence and remaining checks

Local results follow the [testing guide](testing.md). Accessibility and visual reruns overlap with the browser suite.

| Command | Result |
| --- | --- |
| `npm run check` | 82 web and 16 API tests passed, zero lint warnings and zero production audit findings |
| `npm run test:coverage` | 93.44% web library lines and 88.01% API source lines |
| `npm run build` | Both workspaces passed |
| `npm run test:e2e -- --project=chromium --project=mobile` | 48 passed |
| `npm run test:a11y` and `npm run test:visual` | 4 accessibility and 6 layout checks passed with unchanged screenshot baselines |

For focused browser reproduction, run the following command.

```sh
npm run test:e2e -- --project=chromium multitrack-lifecycle.spec.ts playback.spec.ts reference-audio.spec.ts
```

- The [controlled clock](../apps/web/tests/audioTiming.test.ts) passed full playback, jumps, seeks, offsets and the separate stall case from #19. The [lifetime tests](../apps/web/tests/audioCache.test.ts) ran 20 play, stop, replay and jump cycles with eight files. They checked one active timer and position frame during playback, zero after Stop, reuse on replay and source disconnection. The meter scheduler and waveform queue have separate cancellation tests.
- [Chromium lifecycle tests](../apps/web/e2e/multitrack-lifecycle.spec.ts) played the original and replacement samples under the same filename, compared the replacement peak to its waveform and removed the track ten times. They also exercised ten project and mode changes, five navigation cycles and a delayed file read across New. Mixer gain, mute, reference alignment, recovery, offline playback, accessibility and screenshot checks passed on the tested Chromium configurations.
- Firefox and WebKit were unavailable locally. No physical mobile hardware, external audio interface, audible latency, dropout rate or long-session memory plateau was measured. Verify the [device checklist](audio-timing-audit.md) on target hardware. Use smaller sets first. These figures provide no guarantee that 32 full-length tracks fit on a given device.
