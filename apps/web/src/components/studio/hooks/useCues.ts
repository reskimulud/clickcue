import { useCueDurations } from './useCueDurations';
import { useEffect, useRef, useState } from 'react';
import { defaultCue, MAX_CUE_CHARS, type Cue, type CueAudio, type Project } from '@/lib/types';
import { cuePositionAt, type Timeline } from '@/lib/timeline';
import { idbGet, idbSet } from '@/lib/storage';
import { cueCacheKey, synthesizeCue } from '@/lib/tts';
import type { SetSelection, StudioMessages } from '../types';
import type { StudioProject } from './useProject';

export function useCues(
  { project, setProject, audioMap, setAudioMap, updateSong, fileSession }: StudioProject,
  { tt, notify }: StudioMessages,
  setSelection: SetSelection,
) {
  type RenderProgress = { done: number; total: number } | null;
  const cueDurations = useCueDurations(audioMap);
  const [rendering, setRendering] = useState<RenderProgress>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(
    () => () => {
      previewAudioRef.current?.pause();
    },
    [],
  );

  function addCueAtPlayhead(timeline: Timeline, playhead: number) {
    const pos = cuePositionAt(timeline, playhead);
    if (!pos) {
      notify(tt('notify.section-added'), 'err');
      return;
    }
    const cue: Cue = { ...defaultCue(pos.sectionId), bar: pos.bar, beat: pos.beat };
    updateSong((song) => ({ ...song, cues: [...song.cues, cue] }));
    setSelection({ kind: 'cue', id: cue.id });
  }

  function updateCue(id: string, patch: Partial<Cue>) {
    const invalidatesAudio = ['text', 'languageCode', 'voice', 'speakingRate'].some(
      (field) => field in patch,
    );
    updateSong((song) => ({
      ...song,
      cues: song.cues.map((cue) => {
        if (cue.id !== id) return cue;
        const next = { ...cue, ...patch };
        if (invalidatesAudio) delete next.audioKey;
        return next;
      }),
    }));
  }

  function removeCue(id: string) {
    updateSong((song) => ({ ...song, cues: song.cues.filter((cue) => cue.id !== id) }));
    setSelection((prev) => (prev?.kind === 'cue' && prev.id === id ? null : prev));
    if (previewingId === id) stopPreview();
  }

  function hasAudio(cue: Cue): boolean {
    return Boolean(cue.audioKey && audioMap[cue.audioKey]);
  }

  function stopPreview() {
    previewAudioRef.current?.pause();
    previewAudioRef.current = null;
    setPreviewingId(null);
  }

  function previewCue(cue: Cue) {
    if (!cue.audioKey) return;
    const item = audioMap[cue.audioKey];
    if (!item) return;
    stopPreview();
    const audio = new Audio(`data:${item.mimeType};base64,${item.base64}`);
    previewAudioRef.current = audio;
    setPreviewingId(cue.id);
    audio.onended = () => setPreviewingId((current) => (current === cue.id ? null : current));
    audio.onerror = () => {
      setPreviewingId(null);
      notify(tt('notify.preview-error'), 'err');
    };
    audio.play().catch(() => {
      setPreviewingId(null);
      notify(tt('notify.preview-blocked'), 'err');
    });
  }

  async function renderOne(
    cue: Cue,
    baseProject: Project,
    baseAudio: Record<string, CueAudio>,
    force = false,
  ): Promise<{ project: Project; audio: Record<string, CueAudio>; fromServer: boolean }> {
    const text = cue.text.trim();
    if (!text) throw new Error(tt('notify.cue-empty-error'));
    if (text.length > MAX_CUE_CHARS) {
      throw new Error(tt('notify.cue-too-long'));
    }
    const request = {
      text,
      languageCode: cue.languageCode,
      voice: cue.voice,
      speakingRate: cue.speakingRate,
    };
    const key = await cueCacheKey(request);
    let item = force ? undefined : baseAudio[key];
    let fromServer = false;
    if (!item) {
      const cached = force ? undefined : await idbGet<CueAudio>('tts', key).catch(() => undefined);
      if (cached?.base64) {
        item = cached;
      } else {
        item = await synthesizeCue(request);
        fromServer = true;
        await idbSet('tts', key, item).catch(() => undefined);
      }
    }
    const audio = { ...baseAudio, [key]: item };
    const nextProject: Project = {
      ...baseProject,
      song: {
        ...baseProject.song,
        cues: baseProject.song.cues.map((current) =>
          current.id === cue.id ? { ...current, text, audioKey: key } : current,
        ),
      },
    };
    return { project: nextProject, audio, fromServer };
  }

  async function generateCue(cue: Cue, force = false) {
    if (rendering) return;
    const { signal } = fileSession().controller;
    setRendering({ done: 0, total: 1 });
    try {
      const result = await renderOne(cue, project, audioMap, force);
      if (signal.aborted) return;
      // Preserve edits made while an explicit repair was in flight.
      const rendered = result.project.song.cues.find((item) => item.id === cue.id);
      if (!rendered?.audioKey) return;
      const key = rendered.audioKey;
      setAudioMap((prev) => ({ ...prev, [key]: result.audio[key]! }));
      updateSong((song) => ({
        ...song,
        cues: song.cues.map((item) => (item === cue ? rendered : item)),
      }));
      notify(result.fromServer ? tt('notify.cue-created') : tt('notify.cue-cached'));
    } catch (err) {
      if (!signal.aborted) notify((err as Error).message || tt('notify.cue-error'), 'err');
    } finally {
      setRendering(null);
    }
  }

  async function renderAllCues() {
    if (rendering) return;
    const targets = project.song.cues.filter((cue) => cue.text.trim() && !hasAudio(cue));
    if (targets.length === 0) {
      notify(tt('notify.cues-all-have-audio'));
      return;
    }
    let currentProject = project;
    let currentAudio = { ...audioMap };
    let ok = 0;
    let failed = 0;
    let lastError = '';
    setRendering({ done: 0, total: targets.length });
    for (let index = 0; index < targets.length; index++) {
      setRendering({ done: index, total: targets.length });
      const target = targets[index]!;
      const cue = currentProject.song.cues.find((item) => item.id === target.id) ?? target;
      try {
        const result = await renderOne(cue, currentProject, currentAudio);
        currentProject = result.project;
        currentAudio = result.audio;
        ok++;
        setProject(currentProject);
        setAudioMap(currentAudio);
      } catch (err) {
        failed++;
        lastError = (err as Error).message || tt('notify.cue-render-error');
        if (
          /quota|too many|not configured|unable to reach|could not reach|kuota|terlalu banyak|belum dikonfigurasi|tidak bisa menghubungi/i.test(
            lastError,
          )
        )
          break;
      }
    }
    setRendering(null);
    if (failed === 0) notify(tt('notify.cues-rendered', ok));
    else notify(tt('notify.cues-partial', ok, failed, lastError), 'err');
  }

  return {
    cueDurations,
    rendering,
    previewingId,
    addCueAtPlayhead,
    updateCue,
    removeCue,
    hasAudio,
    stopPreview,
    previewCue,
    generateCue,
    renderAllCues,
  };
}

export type Cues = ReturnType<typeof useCues>;
