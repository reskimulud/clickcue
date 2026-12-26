import { base64ToBytes } from './mcue';
import {
  buildTimeline,
  positionAt,
  referenceSchedule,
  type Timeline,
  type TimelinePosition,
} from './timeline';
import type { Cue, CueAudio, Song } from './types';

const LOOKAHEAD_SECONDS = 0.15;
const TICK_MS = 25;

export type TrackName = 'click' | 'cue';
export type TrackLevel = TrackName | 'master' | `reference:${string}`;
export type TrackMuted = {
  click: boolean;
  cue: boolean;
  references: Record<string, boolean>;
};

export interface TrackMix {
  clickGain: number;
  cueGain: number;
  referenceGains: Record<string, number>;
  muted: TrackMuted;
}

const TRACK_NAMES: TrackName[] = ['click', 'cue'];
const MIN_DB = -60;
const defaultMuted = (): TrackMuted => ({ click: false, cue: false, references: {} });

function clampGain(value: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(1.5, Math.max(0, value)) : fallback;
}

function normalizeMix(mix: TrackMix): TrackMix {
  return {
    clickGain: clampGain(mix.clickGain, 1),
    cueGain: clampGain(mix.cueGain, 1),
    referenceGains: Object.fromEntries(
      Object.entries(mix.referenceGains ?? {}).map(([key, value]) => [key, clampGain(value, 0.7)]),
    ),
    muted: {
      click: Boolean(mix.muted?.click),
      cue: Boolean(mix.muted?.cue),
      references: Object.fromEntries(
        Object.entries(mix.muted?.references ?? {}).map(([key, value]) => [key, Boolean(value)]),
      ),
    },
  };
}

export interface PlaybackPosition extends TimelinePosition {
  time: number;
  total: number;
  countInLeft: number;
}

export interface PlaybackOptions {
  song: Song;
  cueAudio: Record<string, CueAudio>;
  /** Connected local files keyed by reference sha256. Missing entries are skipped. */
  referenceFiles: Record<string, Blob>;
  startSectionIndex: number;
  /** Optional timeline start (editor playhead). When set, count-in still uses that section. */
  startTime?: number;
  /** Bus volumes and session mute state; falls back to song gains, unmuted. */
  mix?: TrackMix;
  countIn: boolean;
  onPosition: (position: PlaybackPosition) => void;
  onEnded: () => void;
}

type EngineEvent =
  { time: number; kind: 'accent' | 'beat' | 'sub' } | { time: number; kind: 'cue'; cue: Cue };

function decodeBase64Audio(base64: string): ArrayBuffer {
  const bytes = base64ToBytes(base64);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export class PlaybackEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private tickId: number | null = null;
  private rafId: number | null = null;
  private cueBuffers = new Map<string, AudioBuffer>();
  private referenceBuffers = new Map<string, AudioBuffer>();
  private referenceFiles = new Map<string, Blob>();
  private referenceNodes = new Map<string, { gain: GainNode; analyser: AnalyserNode }>();
  private finished = true;
  private runId = 0;
  private mix: TrackMix = {
    clickGain: 1,
    cueGain: 1,
    referenceGains: {},
    muted: defaultMuted(),
  };
  private buses: Partial<Record<TrackName, GainNode>> = {};
  private analysers = new Map<string, AnalyserNode>();
  private levelData: Float32Array<ArrayBuffer> | null = null;

  async start(options: PlaybackOptions, context?: AudioContext): Promise<void> {
    this.stop();
    const runId = ++this.runId;
    this.mix = normalizeMix(
      options.mix ?? {
        clickGain: options.song.clickGain ?? 1,
        cueGain: options.song.cueGain ?? 1,
        referenceGains: Object.fromEntries(
          options.song.references.map((track) => [track.sha256, track.gain]),
        ),
        muted: defaultMuted(),
      },
    );
    const timeline = buildTimeline(options.song);
    if (timeline.spans.length === 0) throw new Error('Add at least one song section.');
    const targetTime =
      options.startTime !== undefined
        ? Math.min(Math.max(options.startTime, 0), Math.max(0, timeline.duration - 1e-6))
        : undefined;
    const startIndex =
      targetTime !== undefined
        ? Math.max(0, positionAt(timeline, targetTime).sectionIndex)
        : Math.min(Math.max(options.startSectionIndex, 0), timeline.spans.length - 1);
    const target = timeline.spans[startIndex]!;
    const startAt = targetTime ?? target.start;

    // Create/resume inside the user gesture before awaiting decodes (required on iPadOS Safari).
    const ctx = context ?? new AudioContext({ latencyHint: 'interactive' });
    const resumed = ctx.resume();
    this.ctx = ctx;
    this.finished = false;
    try {
      await this.decodeCues(ctx, options.cueAudio);
      await this.decodeReferences(ctx, options.song.references, options.referenceFiles);
      await resumed;
      if (runId !== this.runId) {
        void ctx.close().catch(() => undefined);
        return;
      }

      const master = ctx.createGain();
      const masterAnalyser = ctx.createAnalyser();
      masterAnalyser.fftSize = 512;
      master.connect(masterAnalyser);
      masterAnalyser.connect(ctx.destination);
      this.master = master;
      this.analysers = new Map([['master', masterAnalyser]]);
      this.levelData = new Float32Array(masterAnalyser.fftSize);
      this.buses = {};
      for (const name of TRACK_NAMES) {
        const bus = ctx.createGain();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        bus.connect(analyser);
        analyser.connect(master);
        this.buses[name] = bus;
        this.analysers.set(name, analyser);
      }
      this.applyMix(true);
      const clickBus = this.buses.click!;
      const cueBus = this.buses.cue!;

      const countInBeats = options.countIn ? Math.max(1, target.section.beatsPerBar) : 0;
      const countInDuration = countInBeats * target.beatDuration;
      const countInStart = ctx.currentTime + 0.12;
      const targetCtxTime = countInStart + countInDuration;
      const origin = targetCtxTime - startAt;

      for (let i = 0; i < countInBeats; i++) {
        this.scheduleClick(
          ctx,
          clickBus,
          countInStart + i * target.beatDuration,
          i === 0 ? 'accent' : 'beat',
        );
      }

      const events: EngineEvent[] = [
        ...timeline.clicks
          .filter((click) => click.time >= startAt - 1e-6)
          .map((click) => ({ time: click.time, kind: click.kind })),
        ...timeline.cues
          .filter((entry) => entry.time >= startAt - 1e-6)
          .map((entry) => ({ time: entry.time, kind: 'cue' as const, cue: entry.cue })),
      ].sort((a, b) => a.time - b.time);

      this.referenceNodes = new Map();
      for (const track of options.song.references) {
        const buffer = this.referenceBuffers.get(track.sha256);
        if (!buffer) continue;
        const plan = referenceSchedule(track.offset ?? 0, buffer.duration, startAt);
        if (!plan) continue;
        const gain = ctx.createGain();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        const target = this.referenceTarget(track.sha256);
        gain.gain.value = target;
        gain.connect(analyser).connect(master);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(gain);
        source.start(
          Math.max(targetCtxTime + plan.delay, ctx.currentTime + 0.01),
          Math.min(plan.bufferOffset, buffer.duration),
        );
        this.referenceNodes.set(track.sha256, { gain, analyser });
        this.analysers.set(`reference:${track.sha256}`, analyser);
        this.sources.push(source);
      }

      let pointer = 0;
      const scheduleUntil = () => {
        if (this.finished || this.ctx !== ctx) return;
        const horizon = ctx.currentTime + LOOKAHEAD_SECONDS;
        while (pointer < events.length && origin + events[pointer]!.time <= horizon) {
          const event = events[pointer++]!;
          const when = Math.max(origin + event.time, ctx.currentTime + 0.005);
          if (event.kind === 'cue')
            this.scheduleCue(ctx, cueBus, when, event.cue, options.cueAudio);
          else this.scheduleClick(ctx, clickBus, when, event.kind);
        }
      };
      scheduleUntil();
      this.tickId = window.setInterval(scheduleUntil, TICK_MS);

      let lastReport = 0;
      const report = () => {
        if (this.finished || this.ctx !== ctx) return;
        const elapsed = ctx.currentTime - origin;
        const position = Math.max(startAt, elapsed);
        const clamped = Math.min(position, timeline.duration);
        const pos = positionAt(timeline, clamped);
        const countInLeft = Math.max(0, targetCtxTime - ctx.currentTime);
        let effectivePos = pos;
        if (clamped <= startAt + 1e-6) {
          effectivePos = positionAt(timeline, startAt);
        }
        const now = performance.now();
        if (now - lastReport >= 60) {
          lastReport = now;
          options.onPosition({
            ...effectivePos,
            time: clamped,
            total: timeline.duration,
            countInLeft,
          });
        }
        if (elapsed >= timeline.duration) {
          this.stop();
          options.onEnded();
          return;
        }
        this.rafId = window.requestAnimationFrame(report);
      };
      this.rafId = window.requestAnimationFrame(report);
    } catch (err) {
      if (runId !== this.runId) return;
      this.stop();
      throw err;
    }
  }

  stop(): void {
    this.runId++;
    this.finished = true;
    if (this.tickId !== null) window.clearInterval(this.tickId);
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    this.tickId = null;
    this.rafId = null;
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        // already stopped
      }
      try {
        source.disconnect();
      } catch {
        // ignore
      }
    }
    this.sources = [];
    try {
      this.master?.disconnect();
    } catch {
      // ignore
    }
    this.master = null;
    this.buses = {};
    this.referenceNodes = new Map();
    this.analysers = new Map();
    this.levelData = null;
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined);
  }

  /** Applies bus volumes/mutes to the active context without restarting playback. */
  setMix(mix: TrackMix): void {
    this.mix = normalizeMix(mix);
    this.applyMix();
  }

  /** Post-fader level in dBFS (clamped -60..0) for one bus, reference source, or master. */
  getLevel(source: TrackLevel): number {
    const analyser = this.analysers.get(source);
    if (!analyser) return MIN_DB;
    if (!this.levelData || this.levelData.length !== analyser.fftSize) {
      this.levelData = new Float32Array(analyser.fftSize);
    }
    const data = this.levelData;
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i]! * data[i]!;
    const rms = Math.sqrt(sum / data.length);
    if (rms <= 0) return MIN_DB;
    return Math.max(MIN_DB, Math.min(0, 20 * Math.log10(rms)));
  }

  private referenceTarget(sha256: string): number {
    const gain = this.mix.referenceGains[sha256] ?? 0.7;
    return gain * (this.mix.muted.references[sha256] ? 0 : 1);
  }

  private applyMix(immediate = false): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const targets: Record<TrackName, number> = {
      click: this.mix.clickGain * (this.mix.muted.click ? 0 : 1),
      cue: this.mix.cueGain * (this.mix.muted.cue ? 0 : 1),
    };
    for (const name of TRACK_NAMES) {
      const bus = this.buses[name];
      if (!bus) continue;
      if (immediate) bus.gain.value = targets[name];
      else bus.gain.setTargetAtTime(targets[name], ctx.currentTime, 0.015);
    }
    for (const [sha256, { gain }] of this.referenceNodes) {
      const target = this.referenceTarget(sha256);
      if (immediate) gain.gain.value = target;
      else gain.gain.setTargetAtTime(target, ctx.currentTime, 0.015);
    }
  }

  private async decodeCues(ctx: AudioContext, cueAudio: Record<string, CueAudio>): Promise<void> {
    for (const [key, audio] of Object.entries(cueAudio)) {
      if (this.cueBuffers.has(key)) continue;
      try {
        const buffer = await ctx.decodeAudioData(decodeBase64Audio(audio.base64));
        this.cueBuffers.set(key, buffer);
      } catch {
        console.warn(`Audio cue ${key} failed to decode and will be skipped.`);
      }
    }
  }

  private async decodeReferences(
    ctx: AudioContext,
    tracks: PlaybackOptions['song']['references'],
    files: Record<string, Blob>,
  ): Promise<void> {
    const wanted = new Set(tracks.map((track) => track.sha256));
    for (const key of [...this.referenceBuffers.keys()]) {
      if (!wanted.has(key)) {
        this.referenceBuffers.delete(key);
        this.referenceFiles.delete(key);
      }
    }
    for (const track of tracks) {
      const file = files[track.sha256];
      if (!file) {
        this.referenceBuffers.delete(track.sha256);
        this.referenceFiles.delete(track.sha256);
        continue;
      }
      if (
        this.referenceFiles.get(track.sha256) === file &&
        this.referenceBuffers.has(track.sha256)
      ) {
        continue;
      }
      try {
        const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
        this.referenceBuffers.set(track.sha256, buffer);
        this.referenceFiles.set(track.sha256, file);
      } catch {
        this.referenceBuffers.delete(track.sha256);
        this.referenceFiles.delete(track.sha256);
        throw new Error(
          `Could not load the reference audio "${track.name}". Try another MP3/WAV file.`,
        );
      }
    }
  }

  private scheduleClick(
    ctx: AudioContext,
    dest: AudioNode,
    when: number,
    kind: 'accent' | 'beat' | 'sub',
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freq = kind === 'accent' ? 1568 : kind === 'beat' ? 1046 : 784;
    const peak = kind === 'accent' ? 0.9 : kind === 'beat' ? 0.55 : 0.2;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(peak, when + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
    osc.connect(gain).connect(dest);
    osc.start(when);
    osc.stop(when + 0.07);
    this.sources.push(osc);
  }

  private scheduleCue(
    ctx: AudioContext,
    dest: AudioNode,
    when: number,
    cue: Cue,
    cueAudio: Record<string, CueAudio>,
  ): void {
    if (!cue.audioKey || !cueAudio[cue.audioKey]) return;
    const buffer = this.cueBuffers.get(cue.audioKey);
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(1.5, Math.max(0, cue.gain));
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.min(1, Math.max(-1, cue.pan));
    source.connect(gain).connect(panner).connect(dest);
    source.start(when);
    this.sources.push(source);
  }
}

export function timelineFor(song: Song): Timeline {
  return buildTimeline(song);
}
