import type { Loaded } from '@/lib/songSync';
import type { StudioSync } from '@/lib/studioSync';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { cleanProject } from '@/lib/mcue';
import { idbSet, saveForRedirect, SAVE_KEY } from '@/lib/storage';
import type { CueAudio, Project } from '@/lib/types';

// Serialize metadata writes so an older autosave cannot finish after a redirect save.
export function useProjectSave(
  project: Project | null | undefined,
  audio: Record<string, CueAudio>,
  dragging: boolean,
  sync?: StudioSync,
) {
  const writes = useRef(Promise.resolve());
  const current = useRef<{ project: Project; audio: Record<string, CueAudio> } | null>(null);
  const accepted = useRef<Project['song'] | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const save = useCallback(
    (redirect: boolean, snapshot = current.current) => {
      const queued = sync?.flush();
      const write = writes.current.then(async () => {
        if (!snapshot || typeof indexedDB === 'undefined') throw new Error('Storage unavailable');
        const clean = cleanProject(snapshot.project, snapshot.audio);
        if (redirect) await saveForRedirect(SAVE_KEY, clean, snapshot.audio);
        else await idbSet('kv', SAVE_KEY, clean);
      });
      // A failed background write must never prevent the next retry.
      writes.current = write.catch(() => undefined);
      return redirect ? Promise.all([write, queued]) : write;
    },
    [sync],
  );

  useLayoutEffect(() => {
    if (!project || dragging) return;
    current.current = { project, audio };
    sync?.track(current.current);
    // A draft already committed this exact autosave under the IndexedDB lock.
    // Journal it immediately, avoiding a second, unconditional metadata write.
    if (accepted.current === project.song) void sync?.action('retry');
    else timer.current = window.setTimeout(() => void save(false), 400);
    accepted.current = null;
    return () => {
      window.clearTimeout(timer.current);
      current.current = null;
    };
  }, [project, audio, dragging, save, sync]);

  useLayoutEffect(() => {
    if (!sync) return;
    const hide = () => {
      if (document.hidden && current.current) {
        window.clearTimeout(timer.current);
        void save(false);
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [save, sync]);

  const flushSave = useCallback(async () => {
    // A render or import may finish while the transaction is running.
    let saved;
    do {
      window.clearTimeout(timer.current);
      saved = current.current;
      await save(true);
    } while (saved !== current.current);
    return () => saved === current.current;
  }, [save]);

  // Serialize the incoming song and its MP3s behind any older metadata write.
  function persistCloud(next: Loaded) {
    window.clearTimeout(timer.current);
    return save(true, next);
  }
  function markAccepted(song: Project['song']) {
    accepted.current = song;
  }
  return { flushSave, persistCloud, markAccepted };
}
