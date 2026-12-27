import type { LoopRange } from './loopRange';
import { scheduler, score, startReference, fadeOut } from './loopScheduler';
import { AudioCache, PlaybackError } from './audioDecode';
import { playbackStart, resumeAudio } from './audioRun';
import {
  buildTimeline,
  positionAt,
  referenceSchedule,
  type Timeline,
  type TimelinePosition,
} from './timeline';
import type { Cue, CueAudio, Song } from './types';
import { connectOutput } from './outputRouting';
import * as mixer from './mix';
import type { TrackLevel, TrackMix, TrackName } from './mix';
export type { TrackLevel, TrackMix, TrackName, TrackMuted } from './mix';

const LOOKAHEAD_SECONDS = 0.15;
const TICK_MS = 25;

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
  loop?: LoopRange;
  /** Bus volumes and session mute state; falls back to song gains, unmuted. */
  mix?: TrackMix;
  countIn: boolean;
  clickOnly?: boolean;
  onInterrupted?: () => void;
  onStarted?: () => void;
  onPosition: (position: PlaybackPosition) => void;
  onEnded: () => void;
}

export class PlaybackEngine {
  readonly cache = new AudioCache();
  private current: PlaybackRun | null = null;

  async start(options: PlaybackOptions, context?: AudioContext) {
    this.stop();
    const run = new PlaybackRun(this.cache);
    this.current = run;
    try {
      await run.start(options, context);
    } finally {
      if (this.current === run && run.stopped) this.current = null;
    }
  }

  retainReferences(files: Record<string, Blob>) {
    this.cache.retainReferences(files);
  }

  stop() {
    this.current?.stop();
    this.current = null;
  }

  setMix(mix: TrackMix) {
    this.current?.setMix(mix);
  }

  getLevel(source: TrackLevel) {
    return this.current?.getLevel(source) ?? mixer.MIN_DB;
  }
}

class PlaybackRun {
  constructor(private readonly cache: AudioCache) {}
  private readonly controller = new AbortController();
  private removeListener?: () => void;
  get stopped() {
    return this.controller.signal.aborted;
  }
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly sources = new Set<AudioScheduledSourceNode>();
  private tickId: number | null = null;
  private rafId: number | null = null;
  private referenceNodes = new Map<string, { gain: GainNode; analyser: AnalyserNode }>();
  private mix: TrackMix = mixer.songMix();
  private outputs = new Map<keyof mixer.Routes, ReturnType<typeof connectOutput>>();
  private buses: Partial<Record<TrackName, GainNode>> = {};
  private analysers = new Map<string, AnalyserNode>();
  private levelData: Float32Array<ArrayBuffer> | null = null;

  async start(options: PlaybackOptions, context?: AudioContext): Promise<void> {
    this.mix = mixer.normalizeMix(options.mix ?? mixer.songMix(options.song));
    const { timeline, loop, target, startAt } = playbackStart(options);

    // Create/resume inside the user gesture before awaiting decodes (required on iPadOS Safari).
    const ctx = context ?? new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    let unlocked = false;
    const stateChanged = () => {
      if (this.stopped || ctx.state === 'running') return;
      if (!unlocked && ctx.state === 'suspended') return;
      this.stop();
      options.onInterrupted?.();
    };
    ctx.addEventListener('statechange', stateChanged);
    this.removeListener = () => ctx.removeEventListener('statechange', stateChanged);
    try {
      await resumeAudio(ctx, this.controller.signal);
      if (this.stopped) return;
      unlocked = true;
      const { signal } = this.controller;
      await this.cache.prepare(ctx, signal, options, timeline.cues, startAt, loop?.end);
      if (this.stopped) return;
      if (ctx.state !== 'running') throw new PlaybackError({ kind: 'interrupted' });

      const master = ctx.createGain();
      const masterAnalyser = ctx.createAnalyser();
      masterAnalyser.fftSize = 512;
      master.connect(masterAnalyser);
      masterAnalyser.connect(ctx.destination);
      this.master = master;
      this.analysers = new Map([['master', masterAnalyser]]);
      this.levelData = new Float32Array(masterAnalyser.fftSize);
      this.buses = {};
      for (const name of mixer.TRACK_NAMES) {
        const bus = ctx.createGain();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        bus.connect(analyser);
        this.outputs.set(name, connectOutput(analyser, master, this.mix.routes?.[name]));
        this.buses[name] = bus;
        this.analysers.set(name, analyser);
      }
      this.applyMix(true);
      const clickBus = this.buses.click!;
      const cueBus = this.buses.cue!;

      const countInBeats = options.countIn && !loop ? Math.max(1, target.section.beatsPerBar) : 0;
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

      const events = score(timeline, startAt, loop?.end ?? Infinity, options.clickOnly);
      this.connectReferences(options, ctx, master, startAt, targetCtxTime, loop, events);
      const fill = scheduler(events, origin, loop, (event, when, end, late) => {
        if (event.kind === 'reference') {
          const source = startReference(ctx, event, when, end, late);
          if (source) this.trackSource(source);
        } else if (event.kind === 'cue')
          this.scheduleCue(ctx, cueBus, when, event.cue, options.cueAudio, end);
        else this.scheduleClick(ctx, clickBus, when, event.kind, end);
      });
      const scheduleUntil = () => {
        if (!this.stopped) fill(ctx.currentTime, ctx.currentTime + LOOKAHEAD_SECONDS);
      };
      scheduleUntil();
      this.tickId = window.setInterval(scheduleUntil, TICK_MS);

      let lastReport = 0;
      const report = () => {
        if (this.stopped) return;
        const elapsed = ctx.currentTime - origin;
        const position = Math.max(startAt, elapsed);
        const clamped = loop
          ? startAt + ((position - startAt) % (loop.end - startAt))
          : Math.min(position, timeline.duration);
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
        if (this.stopped) return;
        if (!loop && elapsed >= timeline.duration) {
          this.stop();
          options.onEnded();
          return;
        }
        this.rafId = window.requestAnimationFrame(report);
      };
      this.rafId = window.requestAnimationFrame(report);
      options.onStarted?.();
    } catch (err) {
      if (this.stopped) return;
      this.stop();
      throw err;
    }
  }

  stop(): void {
    if (this.stopped) return;
    this.controller.abort();
    this.removeListener?.();
    this.removeListener = undefined;
    if (this.tickId !== null) window.clearInterval(this.tickId);
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    this.tickId = null;
    this.rafId = null;
    for (const source of this.sources) {
      source.onended = null;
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
    this.sources.clear();
    try {
      this.master?.disconnect();
    } catch {
      // ignore
    }
    this.master = null;
    this.outputs.clear();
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
    this.mix = mixer.normalizeMix(mix);
    for (const [key, route] of this.outputs) route(this.mix.routes?.[key]);
    this.applyMix();
  }

  /** Post-fader level in dBFS (clamped -60..0) for one bus, reference source, or master. */
  getLevel(source: TrackLevel): number {
    const analyser = this.analysers.get(source);
    if (!analyser) return mixer.MIN_DB;
    if (!this.levelData || this.levelData.length !== analyser.fftSize) {
      this.levelData = new Float32Array(analyser.fftSize);
    }
    const data = this.levelData;
    analyser.getFloatTimeDomainData(data);
    return mixer.levelDb(data);
  }

  private connectReferences(
    options: PlaybackOptions,
    ctx: AudioContext,
    master: GainNode,
    startAt: number,
    targetCtxTime: number,
    loop: LoopRange | undefined,
    events: ReturnType<typeof score>,
  ) {
    this.referenceNodes = new Map();
    for (const track of options.clickOnly ? [] : options.song.references) {
      const file = options.referenceFiles[track.sha256];
      if (!file) continue;
      const buffer = this.cache.reference(file);
      if (!buffer) continue;
      const plan = referenceSchedule(track.offset ?? 0, buffer.duration, startAt);
      if (!plan || (loop && track.offset >= loop.end)) continue;
      const gain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      const target = mixer.referenceTarget(this.mix, track.sha256);
      gain.gain.value = target;
      gain.connect(analyser);
      const key = `reference:${track.sha256}` as const;
      this.outputs.set(key, connectOutput(analyser, master, this.mix.routes?.[key]));
      const event = {
        kind: 'reference' as const,
        time: startAt + plan.delay,
        offset: plan.bufferOffset,
        buffer,
        dest: gain,
      };
      if (loop) {
        events.push(event);
      } else {
        const source = startReference(
          ctx,
          event,
          Math.max(targetCtxTime + plan.delay, ctx.currentTime + 0.01),
          Infinity,
        );
        if (source) this.trackSource(source);
      }
      this.referenceNodes.set(track.sha256, { gain, analyser });
      this.analysers.set(key, analyser);
    }
  }

  private applyMix(immediate = false): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const targets = mixer.trackTargets(this.mix);
    for (const name of mixer.TRACK_NAMES) {
      const bus = this.buses[name];
      if (!bus) continue;
      if (immediate) bus.gain.value = targets[name];
      else bus.gain.setTargetAtTime(targets[name], ctx.currentTime, 0.015);
    }
    for (const [sha256, { gain }] of this.referenceNodes) {
      const target = mixer.referenceTarget(this.mix, sha256);
      if (immediate) gain.gain.value = target;
      else gain.gain.setTargetAtTime(target, ctx.currentTime, 0.015);
    }
  }

  private trackSource(source: AudioScheduledSourceNode) {
    this.sources.add(source);
    source.onended = () => {
      source.onended = null;
      if (this.sources.delete(source)) source.disconnect();
    };
  }

  private scheduleClick(
    ctx: AudioContext,
    dest: AudioNode,
    when: number,
    kind: 'accent' | 'beat' | 'sub',
    end = Infinity,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freq = kind === 'accent' ? 1568 : kind === 'beat' ? 1046 : 784;
    const peak = kind === 'accent' ? 0.9 : kind === 'beat' ? 0.55 : 0.2;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    gain.gain.setValueAtTime(0.0001, when);
    const tail = Math.min(when + 0.045, end);
    gain.gain.exponentialRampToValueAtTime(peak, Math.min(when + 0.002, (tail + when) / 2));
    gain.gain.exponentialRampToValueAtTime(0.0001, tail);
    osc.connect(gain).connect(dest);
    osc.start(when);
    osc.stop(Math.min(when + 0.07, end));
    this.trackSource(osc);
  }

  private scheduleCue(
    ctx: AudioContext,
    dest: AudioNode,
    when: number,
    cue: Cue,
    cueAudio: Record<string, CueAudio>,
    end: number,
  ): void {
    if (!cue.audioKey || !cueAudio[cue.audioKey]) return;
    const buffer = this.cache.cue(cueAudio[cue.audioKey]);
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(1.5, Math.max(0, cue.gain));
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.min(1, Math.max(-1, cue.pan));
    source.connect(gain).connect(panner).connect(dest);
    fadeOut(gain.gain, gain.gain.value, when, end);
    source.start(when);
    if (Number.isFinite(end)) source.stop(end);
    this.trackSource(source);
  }
}

export function timelineFor(song: Song): Timeline {
  return buildTimeline(song);
}
