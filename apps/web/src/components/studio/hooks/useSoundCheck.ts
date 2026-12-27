import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { PlaybackEngine } from '@/lib/audio';
import { checkDecoding, type DecodeReport } from '@/lib/audioReadiness';
import { withTestAudio, pulses, type SoundTest } from '@/lib/soundCheck';
import type { StudioProject } from './useProject';

type Result = {
  rate?: number;
  last?: number;
  report?: DecodeReport;
  error?: boolean;
  partial?: boolean;
  sounded?: SoundTest;
};
export function useSoundCheck(
  { project, audioMap, refFiles }: StudioProject,
  engine: RefObject<PlaybackEngine | null>,
) {
  const [result, setResult] = useState<Result>({});
  const [busy, setBusy] = useState<'sound' | 'decode' | null>(null);
  const current = useRef<AbortController | null>(null);
  const stop = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setBusy(null);
  }, []);
  useEffect(() => {
    const leave = () => {
      stop();
      setResult({});
    };
    const visibility = () => {
      if (document.hidden) leave();
    };
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      leave();
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [stop, project, audioMap, refFiles]);

  async function run(test: 'decode' | SoundTest, level: number) {
    const sound = test !== 'decode';
    if (current.current || (sound && !(level > 0))) return;
    const progress: DecodeReport = { checked: 0, brokenCues: [], brokenFiles: [] };
    let unlocked = false;
    const controller = new AbortController();
    current.current = controller;
    const { signal } = controller;
    setBusy(sound ? 'sound' : 'decode');
    try {
      const { value, rate } = await withTestAudio(signal, async (ctx) => {
        if (sound) {
          await pulses(ctx, signal, level, test);
          return;
        }
        unlocked = true;
        engine.current ??= new PlaybackEngine();
        return checkDecoding(
          ctx,
          signal,
          engine.current.cache,
          project.song,
          audioMap,
          refFiles,
          progress,
        );
      });
      if (signal.aborted) return;
      setResult((prev) => ({
        rate,
        last: Date.now(),
        report: value ?? prev.report,
        sounded: sound ? test : undefined,
        partial: sound && prev.partial,
      }));
    } catch {
      if (!signal.aborted)
        setResult((prev) => ({
          error: true,
          last: Date.now(),
          partial: unlocked || prev.partial,
          report: unlocked ? progress : prev.report,
        }));
    } finally {
      if (current.current === controller) stop();
    }
  }
  return { result, busy, run, stop };
}
