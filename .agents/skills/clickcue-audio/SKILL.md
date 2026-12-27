---
name: clickcue-audio
description: Use when changing or debugging Web Audio timing, reference synchronization, gain or mute, playback lifecycle or Sound Check. Not for styling audio controls or voice API requests.
---

# Trace a playback regression

Complete [intake](../../../AGENTS.md) and read the [audio guide](../../../docs/agents/audio-engine.md). Use a synthetic pulse or the repository demo and a reproducible transport sequence.

1. Record start position, tempo map, count-in, offsets, gains, mutes and the expected event. Distinguish UI position from scheduled time and what a person heard.
2. Trace the timeline, trigger, context, source and bus. Reproduce before editing. Add a deterministic regression for the failing boundary. For a timing change record before and after measurements and explain the tolerance.
3. Test rapid stop, restart, jumps, cleanup, offline cues and demo handoff when affected. Run `npm test -w @clickcue/web`, rebuild, then `npm run test:e2e -- --project=chromium playback.spec.ts reference-audio.spec.ts`.
4. Report measured evidence, remaining hardware checks and any browser limits. Pause if the proposed fix changes musical semantics outside the agreed scope.

**Example.** If the cue button shows mute but speech returns on replay, inspect the initial bus gain and the updated gain. A screenshot alone cannot verify silence.
