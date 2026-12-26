import { useEffect, useRef, useState } from 'react';
import { resumeAudio } from '@/lib/audioRun';
import { PlaybackEngine } from '@/lib/audio';
import { parseMcue } from '@/lib/mcue';
import { demo, demoMix, type Muted } from '../demo';

async function loadDemo(signal: AbortSignal) {
  const [project, drums] = await Promise.all([
    fetch(demo.project, { signal }),
    fetch(demo.wav, { signal }),
  ]);
  if (!project.ok || !drums.ok) throw new Error('Demo unavailable');
  const [bytes, file] = await Promise.all([project.arrayBuffer(), drums.blob()]);
  const {
    project: { song },
    audio: cueAudio,
  } = parseMcue(new Uint8Array(bytes));
  return { song, cueAudio, referenceFiles: { [song.references[0]!.sha256]: file } };
}

export function useSoundCheck(onPlay: () => void) {
  const [engine] = useState(() => new PlaybackEngine());
  const data = useRef<Awaited<ReturnType<typeof loadDemo>> | null>(null);
  const current = useRef<AbortController | null>(null);
  const [time, setTime] = useState(0);
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  const [muted, setMuted] = useState<Muted>({ click: false, cue: false, drums: false });
  const latestMix = useRef(muted);

  useEffect(() => {
    function release() {
      current.current?.abort();
      engine.stop();
    }
    function leave() {
      release();
      setTime(0);
      setStatus('idle');
    }
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      release();
    };
  }, [engine]);

  function toggle(track: keyof Muted) {
    const next = { ...muted, [track]: !muted[track] };
    latestMix.current = next;
    setMuted(next);
    if (data.current) engine.setMix(demoMix(data.current.song, next));
  }

  function stop() {
    current.current?.abort();
    engine.stop();
    setStatus('idle');
    setTime(0);
  }

  async function play() {
    stop();
    onPlay();
    setStatus('loading');
    const request = new AbortController();
    current.current = request;
    const { signal } = request;
    try {
      // Unlock Web Audio in the click handler, before fetching the two local files on iOS.
      const context = new AudioContext({ latencyHint: 'interactive' });
      const close = () => {
        void context.close().catch(() => {});
      };
      signal.addEventListener('abort', close, { once: true });
      const [, bundle] = await Promise.all([
        resumeAudio(context, signal),
        data.current ?? loadDemo(signal),
      ]);
      if (signal.aborted) return;
      if (context.state !== 'running') throw new Error('Audio interrupted');
      data.current = bundle;
      // The playback engine owns and closes the context from here.
      signal.removeEventListener('abort', close);
      await engine.start(
        {
          ...bundle,
          mix: demoMix(bundle.song, latestMix.current),
          startSectionIndex: 0,
          countIn: false,
          onStarted: () => setStatus('playing'),
          onInterrupted: () => {
            if (signal.aborted) return;
            stop();
            setStatus('error');
          },
          onPosition: (position) => setTime(position.time),
          onEnded: () => {
            setTime(demo.duration);
            setStatus('idle');
          },
        },
        context,
      );
    } catch {
      if (signal.aborted) return;
      stop();
      setStatus('error');
    }
  }
  return {
    time,
    status,
    muted,
    toggle,
    play,
    stop,
    active: status === 'playing' || status === 'loading',
  };
}
