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

export interface PlaybackPosition extends TimelinePosition {
  time: number;
  total: number;
  countInLeft: number;
}

export interface PlaybackOptions {
  song: Song;
  cueAudio: Record<string, CueAudio>;
  referenceFile: Blob | null;
  startSectionIndex: number;
  /** Optional timeline start (editor playhead). When set, count-in still uses that section. */
  startTime?: number;
  countIn: boolean;
  onPosition: (position: PlaybackPosition) => void;
  onEnded: () => void;
}

type EngineEvent =
  | { time: number; kind: 'accent' | 'beat' | 'sub' }
  | { time: number; kind: 'cue'; cue: Cue };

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
  private referenceBuffer: AudioBuffer | null = null;
  private referenceFile: Blob | null = null;
  private finished = true;
  private runId = 0;

  async start(options: PlaybackOptions): Promise<void> {
    this.stop();
    const runId = ++this.runId;
    const timeline = buildTimeline(options.song);
    if (timeline.spans.length === 0) throw new Error('Tambahkan minimal satu bagian lagu.');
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
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    const resumed = ctx.resume();
    this.ctx = ctx;
    this.finished = false;
    try {
      await this.decodeCues(ctx, options.cueAudio);
      await this.decodeReference(ctx, options.referenceFile);
      await resumed;
      if (runId !== this.runId) {
        void ctx.close().catch(() => undefined);
        return;
      }

      const master = ctx.createGain();
      master.connect(ctx.destination);
      this.master = master;

      const countInBeats = options.countIn ? Math.max(1, target.section.beatsPerBar) : 0;
      const countInDuration = countInBeats * target.beatDuration;
      const countInStart = ctx.currentTime + 0.12;
      const targetCtxTime = countInStart + countInDuration;
      const origin = targetCtxTime - startAt;

      for (let i = 0; i < countInBeats; i++) {
        this.scheduleClick(ctx, master, countInStart + i * target.beatDuration, i === 0 ? 'accent' : 'beat');
      }

      const events: EngineEvent[] = [
        ...timeline.clicks
          .filter((click) => click.time >= startAt - 1e-6)
          .map((click) => ({ time: click.time, kind: click.kind })),
        ...timeline.cues
          .filter((entry) => entry.time >= startAt - 1e-6)
          .map((entry) => ({ time: entry.time, kind: 'cue' as const, cue: entry.cue })),
      ].sort((a, b) => a.time - b.time);

      if (this.referenceBuffer && options.referenceFile) {
        const buffer = this.referenceBuffer;
        const plan = referenceSchedule(
          options.song.referenceOffset ?? 0,
          buffer.duration,
          startAt,
        );
        if (plan) {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          const gain = ctx.createGain();
          gain.gain.value = Math.min(1.5, Math.max(0, options.song.referenceGain));
          source.connect(gain).connect(master);
          source.start(
            Math.max(targetCtxTime + plan.delay, ctx.currentTime + 0.01),
            Math.min(plan.bufferOffset, buffer.duration),
          );
          this.sources.push(source);
        }
      }
      this.referenceFile = options.referenceFile;

      let pointer = 0;
      const scheduleUntil = () => {
        if (this.finished || this.ctx !== ctx) return;
        const horizon = ctx.currentTime + LOOKAHEAD_SECONDS;
        while (pointer < events.length && origin + events[pointer]!.time <= horizon) {
          const event = events[pointer++]!;
          const when = Math.max(origin + event.time, ctx.currentTime + 0.005);
          if (event.kind === 'cue') this.scheduleCue(ctx, master, when, event.cue, options.cueAudio);
          else this.scheduleClick(ctx, master, when, event.kind);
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
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined);
  }

  private async decodeCues(ctx: AudioContext, cueAudio: Record<string, CueAudio>): Promise<void> {
    for (const [key, audio] of Object.entries(cueAudio)) {
      if (this.cueBuffers.has(key)) continue;
      try {
        const buffer = await ctx.decodeAudioData(decodeBase64Audio(audio.base64));
        this.cueBuffers.set(key, buffer);
      } catch {
        console.warn(`Audio cue ${key} gagal didekode dan akan dilewati.`);
      }
    }
  }

  private async decodeReference(ctx: AudioContext, file: Blob | null): Promise<void> {
    if (!file) {
      this.referenceBuffer = null;
      this.referenceFile = null;
      return;
    }
    if (this.referenceFile === file && this.referenceBuffer) return;
    try {
      const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
      this.referenceBuffer = buffer;
      this.referenceFile = file;
    } catch {
      this.referenceBuffer = null;
      this.referenceFile = null;
      throw new Error(
        'Audio referensi tidak bisa dibaca browser. Coba format MP3/WAV lain atau hubungkan ulang filenya.',
      );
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
