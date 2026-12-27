import assert from 'node:assert/strict';
import test from 'node:test';
import { reference, setup } from './audioClock';
import { songMix } from '../src/lib/mix';
import { PlaybackEngine } from '../src/lib/audio';
import { createDefaultProject } from '../src/lib/types';

test('playback applies mute and volume immediately on every start', async (t) => {
  const gains: { value: number }[] = [];
  const engine = new PlaybackEngine();
  const { song } = createDefaultProject();

  // Start between beats and capture the faders feeding the three meters.
  class AudioContextStub extends EventTarget {
    state = 'running';
    currentTime = 0;
    async resume() {}
    async close() {}
    createChannelMerger() {
      return { connect() {} };
    }
    createAnalyser() {
      return { context: this, connect() {} };
    }
    createGain() {
      const gain = { value: 1 };
      return {
        gain,
        connect(dest: object) {
          if ('context' in dest) gains.push(gain);
        },
        disconnect() {},
      };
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

test('each post-fader meter feeds its own route through changes and reset', async (t) => {
  const { engine, clock, options } = setup(t);
  reference(options, 0, 'bass');
  reference(options, 0, 'keys');
  const mix = songMix(options.song);
  options.mix = {
    ...mix,
    routes: { click: 'left', cue: 'right', 'reference:bass': 'right' },
  };
  const outputs: { value: number }[][] = [];
  const create = clock.createAnalyser.bind(clock);
  clock.createAnalyser = () => {
    const analyser = create();
    const legs: { value: number }[] = [];
    outputs.push(legs);
    analyser.connect = (dest) => {
      if (dest && typeof dest === 'object' && 'gain' in dest) legs.push((dest as GainNode).gain);
      return dest;
    };
    return analyser;
  };
  const routes = () => outputs.slice(1).map((legs) => legs.map((leg) => leg.value));
  const stereo = [1, 0, 0];
  const left = [0, 1, 0];
  const right = [0, 0, 1];
  await engine.start(options, clock.asContext());
  assert.deepEqual(routes(), [left, right, right, stereo]);
  const starts = clock.starts.length;
  engine.setMix({ ...mix, routes: { cue: 'left', 'reference:keys': 'right' } });
  assert.deepEqual(routes(), [stereo, left, stereo, right]);
  engine.setMix(mix);
  assert.deepEqual(routes(), [stereo, stereo, stereo, stereo]);
  assert.equal(clock.starts.length, starts);
  assert.equal(clock.closed, 0);
});
