import { useCallback, useEffect, useRef, useState } from 'react';
import { createDefaultProject, type CueAudio, type Project } from '@/lib/types';
import { getLocale } from '@/lib/i18n';
import { idbGet, idbSet } from '@/lib/storage';
import { cleanProject, sanitizeSong } from '@/lib/mcue';
import { restoreReferences } from '../files';

const SAVE_KEY = 'current';

export function useProject() {
  const [project, setProject] = useState<Project | null>(null);
  const [audioMap, setAudioMap] = useState<Record<string, CueAudio>>({});
  const [refFiles, setRefFiles] = useState<Record<string, File>>({});
  const session = useRef<{
    controller: AbortController;
    pending: Set<string>;
    revision: number;
  } | null>(null);
  const loadProject = useCallback(async (next: Project, audio: Record<string, CueAudio>) => {
    session.current?.controller.abort();
    const controller = new AbortController();
    const pending = new Set(next.song.references.map((track) => track.sha256));
    session.current = { controller, pending, revision: 0 };
    setProject(next);
    setAudioMap(audio);
    setRefFiles({});
    const resolved = await restoreReferences(next.song.references, controller.signal);
    if (controller.signal.aborted) return;
    for (const key of Object.keys(resolved)) if (!pending.has(key)) delete resolved[key];
    // A manual connection made while restoration ran always wins.
    setRefFiles((current) => ({ ...resolved, ...current }));
    pending.clear();
  }, []);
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
      const cleaned = cleanProject(next, restored);
      await loadProject(cleaned, restored);
    })();
    return () => {
      cancelled = true;
      session.current?.controller.abort();
    };
  }, [loadProject]);

  // Autosave project metadata; cue audio stays in its own cache store.
  useEffect(() => {
    if (!project) return;
    const timer = window.setTimeout(() => {
      const clean = cleanProject(project, audioMap);
      idbSet('kv', SAVE_KEY, clean).catch(() => undefined);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [project, audioMap]);
  function updateSong(update: (song: Project['song']) => Project['song']) {
    setProject((prev) => (prev ? { ...prev, song: update(prev.song) } : prev));
  }

  return project
    ? {
        project,
        setProject,
        audioMap,
        setAudioMap,
        refFiles,
        setRefFiles,
        updateSong,
        loadProject,
        fileSession,
      }
    : null;
}

export type StudioProject = NonNullable<ReturnType<typeof useProject>>;
