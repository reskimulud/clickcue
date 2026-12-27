import { resumeAudio } from './audioRun';

// Own a temporary context even for silent checks. Never resume the transport
// context or let a delayed browser unlock start a cancelled test.
export async function withTestAudio<T>(
  signal: AbortSignal,
  inspect: (context: AudioContext) => Promise<T>,
  ctx = new AudioContext({ latencyHint: 'interactive' }),
) {
  let fail!: () => void;
  const cancelled = new Promise<never>((_, reject) => {
    fail = () => reject(new Error('Audio check stopped'));
  });
  const changed = () => {
    if (ctx.state !== 'running') fail();
  };
  const timer = setTimeout(fail, 30000);
  signal.addEventListener('abort', fail, { once: true });
  try {
    signal.throwIfAborted();
    await Promise.race([resumeAudio(ctx, signal), cancelled]);
    signal.throwIfAborted();
    ctx.addEventListener('statechange', changed);
    const value = await Promise.race([inspect(ctx), cancelled]);
    return { value, rate: ctx.sampleRate };
  } finally {
    signal.removeEventListener('abort', fail);
    clearTimeout(timer);
    ctx.removeEventListener('statechange', changed);
    if (ctx.state !== 'closed') void ctx.close().catch(() => undefined);
  }
}

export type SoundTest = 'sequence' | 'left' | 'right';

export async function pulses(
  ctx: AudioContext,
  signal: AbortSignal,
  clickGain: number,
  test: SoundTest = 'sequence',
) {
  if (!(clickGain > 0) || signal.aborted) return;
  const sources: OscillatorNode[] = [];
  const start = ctx.currentTime + 0.06;
  const stop = () => {
    for (const node of sources) {
      node.onended = null;
      node.stop();
      node.disconnect();
    }
  };
  let finish!: () => void;
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  signal.addEventListener('abort', finish, { once: true });
  const interrupted = () => {
    if (ctx.state !== 'running') finish();
  };
  ctx.addEventListener('statechange', interrupted);
  try {
    const pans = test === 'sequence' ? [-1, 1, 0] : [test === 'left' ? -1 : 1];
    for (const pan of pans) {
      const at = start + sources.length * 0.5;
      const source = ctx.createOscillator();
      const envelope = ctx.createGain();
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      envelope.gain.setValueAtTime(0.00001, at);
      envelope.gain.exponentialRampToValueAtTime(
        Math.max(0.00001, Math.min(1, clickGain) * 0.06),
        at + 0.01,
      );
      envelope.gain.exponentialRampToValueAtTime(0.00001, at + 0.18);
      source.connect(envelope).connect(panner).connect(ctx.destination);
      if (sources.length === pans.length - 1) source.onended = finish;
      source.start(at);
      sources.push(source);
      source.stop(at + 0.19);
    }
    await done;
  } finally {
    ctx.removeEventListener('statechange', interrupted);
    signal.removeEventListener('abort', finish);
    stop();
  }
}
