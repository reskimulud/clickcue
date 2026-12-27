# Web Audio review guide

Trace a failing gesture from [usePlayback](../../apps/web/src/components/studio/hooks/usePlayback.ts) through the [timeline](../../apps/web/src/lib/timeline.ts), [engine](../../apps/web/src/lib/audio.ts) and [mixer](../../apps/web/src/lib/mix.ts). The landing demo shares the engine. Use synthetic pulses or the bundled demo.

| Concern | Preserve | Failure to watch for | Check |
| --- | --- | --- | --- |
| Musical time | Derive positions from the section spans, BPM, beat unit, bar count and subdivisions. | Assuming every section is 4/4 or extending the previous tempo. | Compare the first click and cue across a tempo or meter boundary and the final position. |
| Scheduling | Use `AudioContext.currentTime` and absolute source start times. The interval fills the lookahead window. Animation frames report UI position. | Using frame count, wall time or timer delivery as the beat clock. | Compare scheduled timestamps against the timeline. Measure audible latency separately. |
| Starts and jumps | Resume the context inside the gesture. Editor seeks start at the playhead. Live section starts honor count-in. | Waiting for file decoding before resuming, double count-ins or restarting a stopped run. | Exercise Play, Stop, Play and rapid section jumps while decoding is pending. |
| References | Use `referenceSchedule` to translate timeline offsets to delay or buffer offset. Reconnect by fingerprint. | Restarting every reference from zero on seek, or keeping a detached source audible. | Seek before and after a positive offset, test a negative offset and a finished clip. |
| Mixing | Apply the current gains and session mute at startup and during playback. Read post-fader levels. | Muting by overwriting a saved gain or visually updating a button without changing the graph. | Inspect bus gains, listen, stop and replay, then toggle Live Mode. |

## Rehearsal

Use the Editor range [A, B) for decoding and scheduling. Schedule each cycle from the original clock, seek references on each pass and end sources by B. Skip stale attacks after a stall. Check the [loop regression](../../apps/web/tests/loop.test.ts), including click-only recovery and the Live Mode bypass. A loop has no count-in.

Routing lives in [outputRouting](../../apps/web/src/lib/outputRouting.ts) between the post-fader track analysers and master. Keep count-in on the click bus and preserve per-reference routing by fingerprint. Run [routing.spec.ts](../../apps/web/e2e/routing.spec.ts) for sample checks and transport integration. Report the [physical check](../live-preflight.md#physical-mixer-check) separately.

## Cancellation and failures

Follow the Studio request identifier and the abort signal of each PlaybackRun through asynchronous work. Check late success and rejection paths for stale writes, callbacks and errors. Stop sources, release owned resources and cancel timers and animation frames on stop or teardown. Reusable decoded buffers have a different lifetime from playing nodes. Check demo-to-video handoff and navigation away.

The [decoder](../../apps/web/src/lib/audioDecode.ts) reports the first scheduled cue or connected reference that fails to decode before scheduling begins. Concurrent reference failures can arrive in any order. Preserve the original track index. Only cache a completed decode for its original input object while the run is active. The [resume helper](../../apps/web/src/lib/audioRun.ts) bounds a pending unlock to eight seconds. After unlock, a reported suspension, interruption or unexpected close ends the run. Require a new gesture to retry. Test that click-only bypasses all cue and reference sources without changing the mix. See the [timing audit](../audio-timing-audit.md). Distinguish unavailable files, decode failures, interrupted contexts and missing rendered speech. Reproduce the observed behavior before promising recovery. Never start sound unexpectedly or call paid TTS to compensate for a failure.

## Multitrack playback

Prune the playback cache when connected file objects change. Keep unchanged files warm across Stop and replay. Reset the engine on project replacement. Check delayed file reads, stale waveform jobs and ended source disconnection alongside the playback request identifier. Keep the [waveform queue](../../apps/web/src/lib/waveformQueue.ts) bounded and give startup priority. Measure meter reads separately from scheduling. The [performance audit](../audio-performance-audit.md) gives reproduction steps, budgets and device limits.

## Live Mode preflight

Keep inventory and offline probes silent. Only an explicit gesture may start the test context. Reuse the engine cache for valid inputs, honour cancellation and give transport starts priority. A cancelled test must close its context without changing the playhead. Confirm that checking a damaged clip makes no TTS request and that only explicit repair bypasses the voice cache. Exercise screen lock release and reacquisition independently of audio recovery. Follow the [preflight checklist](../live-preflight.md).

Use the [audio skill](../../.agents/skills/clickcue-audio/SKILL.md) for regression evidence. A passing graph assertion alone cannot establish audible timing on a physical device.
