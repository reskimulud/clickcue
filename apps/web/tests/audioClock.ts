import type { TestContext } from 'node:test';
import { PlaybackEngine, type PlaybackOptions } from '../src/lib/audio';
import { createDefaultProject, defaultCue } from '../src/lib/types';

export class AudioClock extends EventTarget {
  currentTime = 0;
  state = 'running';
  starts: { type: string; time: number; offset: number; end?: number; buffer?: AudioBuffer }[] = [];
  disconnected = 0;
  decodeCount = 0;
  closed = 0;
  asContext() {
    return this as unknown as AudioContext;
  }
  change(state: string) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
  async resume() {}
  async close() {
    this.closed++;
    this.change('closed');
  }
  async decodeAudioData(bytes: ArrayBuffer) {
    if (!bytes.byteLength) throw new Error('empty');
    this.decodeCount++;
    return { duration: 120 } as AudioBuffer;
  }
  createGain() {
    const gain = {
      value: 1,
      setValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
      linearRampToValueAtTime(value: number) {
        gain.value = value;
      },
      setTargetAtTime() {},
    };
    return { gain, connect: (dest: unknown) => dest, disconnect() {} };
  }
  createChannelMerger() {
    return this.createGain();
  }
  createAnalyser() {
    return { ...this.createGain(), context: this };
  }
  createStereoPanner() {
    return { ...this.createGain(), pan: { value: 0 } };
  }
  createOscillator() {
    let entry: AudioClock['starts'][number] | undefined;
    const source = {
      ...this.createGain(),
      frequency: { setValueAtTime() {} },
      buffer: undefined as AudioBuffer | undefined,
      start: (time: number, offset?: number) => {
        const type = !source.buffer ? 'click' : offset === undefined ? 'cue' : 'reference';
        entry = { type, time, offset: offset ?? 0, buffer: source.buffer };
        this.starts.push(entry);
      },
      stop(end?: number) {
        if (entry && end !== undefined) entry.end = end;
      },
      disconnect: () => this.disconnected++,
    };
    return source;
  }
  createBufferSource() {
    return this.createOscillator();
  }
}

export function setup(t: TestContext) {
  const engine = new PlaybackEngine();
  const ticks = new Map<number, () => void>();
  const frames = new Map<number, () => void>();
  let serial = 0;
  Object.assign(globalThis, {
    window: {
      setInterval(fn: () => void) {
        ticks.set(++serial, fn);
        return serial;
      },
      clearInterval(id: number) {
        ticks.delete(id);
      },
      requestAnimationFrame(fn: () => void) {
        frames.set(++serial, fn);
        return serial;
      },
      cancelAnimationFrame(id: number) {
        frames.delete(id);
      },
    },
  });
  t.after(() => {
    engine.stop();
    Reflect.deleteProperty(globalThis, 'window');
  });
  const clock = new AudioClock();
  const { song } = createDefaultProject();
  song.cues = [{ ...defaultCue(song.sections[0]!.id), audioKey: 'tone' }];
  const options: PlaybackOptions = {
    song,
    cueAudio: { tone: { base64: 'AQ==', mimeType: 'audio/wav' } },
    referenceFiles: {},
    startSectionIndex: 0,
    countIn: false,
    onPosition() {},
    onEnded() {},
  };
  function advance(seconds: number) {
    clock.currentTime = seconds;
    for (const tick of ticks.values()) tick();
    for (const [id, frame] of [...frames]) {
      frames.delete(id);
      frame();
    }
  }
  return { engine, clock, options, ticks, frames, advance };
}

export function reference(options: PlaybackOptions, offset: number, id = 'track') {
  options.song.references.push({ sha256: id, name: id, size: 1, gain: 1, offset });
  options.referenceFiles[id] = new Blob(['x']);
}
