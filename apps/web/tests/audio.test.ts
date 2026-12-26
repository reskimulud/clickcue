import assert from 'node:assert/strict';
import test from 'node:test';
import { PlaybackEngine } from '../src/lib/audio';
import { createDefaultProject } from '../src/lib/types';

test('playback applies mute and volume immediately on every start', async (t) => {
  const gains: { value: number }[] = [];
  const engine = new PlaybackEngine();
  const { song } = createDefaultProject();

  // Start between beats so only the master, click and cue buses are created.
  class AudioContextStub extends EventTarget {
    state = 'running';
    currentTime = 0;
    async resume() {}
    async close() {}
    createAnalyser() {
      return { connect() {} };
    }
    createGain() {
      const gain = { value: 1 };
      gains.push(gain);
      return { gain, connect() {}, disconnect() {} };
    }
  }

  Object.assign(globalThis, {
    AudioContext: AudioContextStub,
    window: {
      setInterval: () => 1,
      requestAnimationFrame: () => 1,
      clearInterval() {},
      cancelAnimationFrame() {},
    },
  });
  t.after(() => {
    engine.stop();
    Reflect.deleteProperty(globalThis, 'AudioContext');
    Reflect.deleteProperty(globalThis, 'window');
  });

  for (const [click, cue] of [
    [true, false],
    [false, true],
    [true, true],
    [false, false],
  ]) {
    gains.length = 0;
    await engine.start({
      song,
      cueAudio: {},
      referenceFiles: {},
      startSectionIndex: 0,
      startTime: 0.25,
      countIn: false,
      mix: {
        clickGain: 0.4,
        cueGain: 0.6,
        referenceGains: {},
        muted: { click, cue, references: {} },
      },
      onPosition() {},
      onEnded() {},
    });
    assert.deepEqual(
      gains.map((gain) => gain.value),
      [1, click ? 0 : 0.4, cue ? 0 : 0.6],
    );
  }
});
