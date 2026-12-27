import { renderIdentity, validateCueKeys, withRenders } from '@/lib/cueRenders';
import { useProjectHistory } from './useProjectHistory';
import type { Direction } from '@/lib/projectHistory';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDefaultProject, type Cue, type CueAudio, type Project } from '@/lib/types';
import { getLocale } from '@/lib/i18n';
import { idbGet, idbSet } from '@/lib/storage';
import { cleanProject, sanitizeSong } from '@/lib/mcue';
import { restoreReferences } from '../files';

const SAVE_KEY = 'current';

export function useProject() {
  const history = useProjectHistory();
  const { reset, project: rawProject, dragging } = history;
  const [renders, setRenders] = useState(new Map<string, string>());
  const project = useMemo(
    () => rawProject && withRenders(rawProject, renders),
    [rawProject, renders],
  );
  const [audioMap, setAudioMap] = useState<Record<string, CueAudio>>({});
  const [refFiles, setRefFiles] = useState<Record<string, File>>({});
  const session = useRef<{
    controller: AbortController;
    pending: Set<string>;
    revision: number;
  } | null>(null);
  const loadProject = useCallback(
    async (next: Project, audio: Record<string, CueAudio>) => {
      session.current?.controller.abort();
      const controller = new AbortController();
      const pending = new Set(next.song.references.map((track) => track.sha256));
      session.current = { controller, pending, revision: 0 };
      reset(next);
      setRenders(new Map());
      setAudioMap(audio);
      setRefFiles({});
      const resolved = await restoreReferences(next.song.references, controller.signal);
      if (controller.signal.aborted) return;
      for (const key of Object.keys(resolved)) if (!pending.has(key)) delete resolved[key];
      // A manual connection made while restoration ran always wins.
      setRefFiles((current) => ({ ...resolved, ...current }));
      pending.clear();
    },
    [reset],
  );
  function fileSession() {
    return session.current!;
  }
  useEffect(() => {
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      process.env.NODE_ENV === 'production'
    ) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let next: Project | null = null;
      try {
        const saved = await idbGet<Project>('kv', SAVE_KEY);
        if (saved && saved.format === 1 && saved.song) {
          next = { ...saved, song: sanitizeSong(saved.song) };
        }
      } catch {
        // IndexedDB unavailable: start fresh
      }
      if (!next) next = createDefaultProject(getLocale());

      const restored: Record<string, CueAudio> = {};
      for (const key of Object.keys(next.audio ?? {})) {
        try {
          const audio = await idbGet<CueAudio>('tts', key);
          if (audio?.base64) restored[key] = audio;
        } catch {
          // skip missing cache entry
        }
      }
      if (cancelled) return;
      const cleaned = cleanProject(await validateCueKeys(next), restored);
      if (cancelled) return;
      await loadProject(cleaned, restored);
    })();
    return () => {
      cancelled = true;
      session.current?.controller.abort();
    };
  }, [loadProject]);

  // Autosave project metadata; cue audio stays in its own cache store.
  useEffect(() => {
    if (!project || dragging) return;
    const timer = window.setTimeout(() => {
      const clean = cleanProject(project, audioMap);
      idbSet('kv', SAVE_KEY, clean).catch(() => undefined);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [project, audioMap, dragging]);

  function saveRender(cue: Cue, key: string, item: CueAudio) {
    setAudioMap((prev) => ({ ...prev, [key]: item }));
    setRenders((prev) => new Map(prev).set(renderIdentity(cue), key));
  }

  function step(direction: Direction) {
    const target = history.targetSong(direction);
    if (!target || dragging) return;
    const active = fileSession();
    active.revision++;
    history.step(direction);
    const retained = new Set(target.references.map((track) => track.sha256));
    for (const key of active.pending) if (!retained.has(key)) active.pending.delete(key);
    setRefFiles((files) =>
      Object.fromEntries(Object.entries(files).filter(([key]) => retained.has(key))),
    );
  }

  return project
    ? {
        project,
        history,
        step,
        audioMap,
        saveRender,
        refFiles,
        setRefFiles,
        updateSong: history.updateSong,
        loadProject,
        fileSession,
      }
    : null;
}

export type StudioProject = NonNullable<ReturnType<typeof useProject>>;
