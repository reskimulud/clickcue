import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { inventory } from '@/lib/audioReadiness';
import { shellStatus, savedStatus, type OfflineReport } from '@/lib/offlineReadiness';
import type { StudioProject } from './useProject';
import type { Playback } from './usePlayback';

const pending: OfflineReport = { shell: 'checking', saved: 'checking', clips: 'checking' };
function useOffline({ project, audioMap }: StudioProject) {
  const [offline, setOffline] = useState(pending);
  const [online, setOnline] = useState(() => navigator.onLine);
  const current = useRef<AbortController | null>(null);
  const refresh = useCallback(
    async (prepare = false) => {
      current.current?.abort();
      const controller = new AbortController();
      current.current = controller;
      const { signal } = controller;
      setOffline(pending);
      const timer = setTimeout(() => {
        if (!signal.aborted) {
          controller.abort();
          setOffline({ shell: 'unknown', saved: 'unknown', clips: 'unknown' });
        }
      }, 32000);
      signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
      try {
        const [shell, data] = await Promise.all([
          shellStatus(prepare, signal),
          savedStatus(project, audioMap, signal),
        ]);
        if (!signal.aborted) setOffline({ ...data, shell });
      } catch {
        if (!signal.aborted) setOffline({ shell: 'failed', saved: 'unknown', clips: 'unknown' });
      } finally {
        clearTimeout(timer);
      }
    },
    [project, audioMap],
  );
  useEffect(() => {
    // Let the debounced autosave settle before comparing the saved revision.
    const timer = setTimeout(() => {
      if (!current.current) void refresh();
    }, 550);
    const changed = () => {
      setOnline(navigator.onLine);
      if (!document.hidden) void refresh();
    };
    window.addEventListener('online', changed);
    window.addEventListener('offline', changed);
    document.addEventListener('visibilitychange', changed);
    let workers: ServiceWorkerContainer | undefined;
    try {
      workers = navigator.serviceWorker;
      workers?.addEventListener('controllerchange', changed);
    } catch {
      // A blocked storage policy can deny access to the container itself.
    }
    return () => {
      clearTimeout(timer);
      current.current?.abort();
      current.current = null;
      window.removeEventListener('online', changed);
      window.removeEventListener('offline', changed);
      document.removeEventListener('visibilitychange', changed);
      workers?.removeEventListener('controllerchange', changed);
    };
  }, [refresh]);
  return { offline, online, refresh };
}

function checkContext(playback: Playback) {
  const { busy, result } = playback.checks;
  const supported = typeof AudioContext !== 'undefined';
  const failure = playback.failure;
  const audioFailed =
    result.error || failure?.kind === 'context' || failure?.kind === 'interrupted';
  const context = !supported
    ? 'unsupported'
    : busy
      ? 'checking'
      : audioFailed
        ? 'failed'
        : result.rate || playback.status === 'playing'
          ? 'ready'
          : 'unknown';
  return { supported, context, audioFailed };
}

export function usePreflight(state: StudioProject, playback: Playback) {
  const storage = useOffline(state);
  const { project, audioMap, refFiles } = state;
  const inputs = useMemo(
    () => inventory(project.song, audioMap, refFiles),
    [project.song, audioMap, refFiles],
  );
  const { busy, result } = playback.checks;
  const report = result.report;
  const { supported, context, audioFailed } = checkContext(playback);
  const failure = playback.failure;
  const brokenCues = report?.brokenCues ?? [];
  const brokenFiles = report?.brokenFiles ?? [];
  const broken =
    brokenCues.length + brokenFiles.length ||
    failure?.kind === 'cue' ||
    failure?.kind === 'reference';
  const available =
    inputs.cues.length -
    inputs.missingCues.length +
    project.song.references.length -
    inputs.disconnected.length;
  const decoding = !available
    ? 'na'
    : busy === 'decode'
      ? 'checking'
      : broken
        ? 'failed'
        : report && !result.partial
          ? 'ready'
          : 'unknown';
  const offlineReady = Object.values(storage.offline).every((value) => value === 'ready');
  const attention = !!(
    broken ||
    inputs.missingCues.length ||
    inputs.disconnected.length ||
    audioFailed ||
    !supported
  );
  return {
    ...storage,
    ...inputs,
    refs: project.song.references.length,
    offlineReady,
    attention,
    brokenCues,
    brokenFiles,
    context,
    decoding,
    supported,
  };
}
export type Preflight = ReturnType<typeof usePreflight>;
