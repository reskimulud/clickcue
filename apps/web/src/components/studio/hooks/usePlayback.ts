import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { positionAt, type Timeline } from '@/lib/timeline';
import { PlaybackEngine, type PlaybackPosition, type TrackMix } from '@/lib/audio';
import type { Mode, StudioMessages } from '../types';
import type { StudioProject } from './useProject';

export function usePlayback(
  { project, audioMap, refFiles }: StudioProject,
  timeline: Timeline,
  mix: TrackMix,
  { tt, notify }: StudioMessages,
  stopPreview: () => void,
) {
  const [mode, setMode] = useState<Mode>('editor');
  const [playing, setPlaying] = useState(false);
  const [liveSection, setLiveSection] = useState(0);
  const [livePos, setLivePos] = useState<PlaybackPosition | null>(null);
  const [countIn, setCountIn] = useState(true);
  const [playhead, setPlayhead] = useState(0);
  const engineRef = useRef<PlaybackEngine | null>(null);

  useEffect(() => {
    engineRef.current?.setMix(mix);
  }, [mix]);
  useEffect(
    () => () => {
      engineRef.current?.stop();
    },
    [],
  );

  // Only clamp after a timeline edit. Finishing playback can land exactly at the end.
  const [previousTimeline, setPreviousTimeline] = useState(timeline);
  if (previousTimeline !== timeline) {
    setPreviousTimeline(timeline);
    setPlayhead((current) => Math.min(Math.max(0, current), Math.max(0, timeline.duration - 1e-6)));
  }

  function changeMode(next: Mode) {
    if (next === mode) return;
    stopPreview();
    stopPlayback();
    setMode(next);
  }

  function stopPlayback() {
    engineRef.current?.stop();
    setPlaying(false);
    setLivePos(null);
  }

  async function startEditorPlayback() {
    if (project.song.sections.length === 0) {
      notify(tt('notify.section-added'), 'err');
      return;
    }
    if (playing) {
      stopPlayback();
      return;
    }
    const total = timeline.duration;
    let from = playhead >= total - 0.01 ? 0 : playhead;
    from = Math.min(Math.max(0, from), Math.max(0, total - 1e-6));
    stopPreview();
    engineRef.current ??= new PlaybackEngine();
    setPlaying(true);
    setLivePos(null);
    setPlayhead(from);
    try {
      await engineRef.current.start({
        song: project.song,
        cueAudio: audioMap,
        referenceFiles: refFiles,
        startSectionIndex: Math.max(0, positionAt(timeline, from).sectionIndex),
        startTime: from,
        mix,
        countIn: false,
        onPosition: (position) => setPlayhead(position.time),
        onEnded: () => {
          setPlaying(false);
          setLivePos(null);
          setPlayhead(total);
        },
      });
    } catch (err) {
      setPlaying(false);
      setLivePos(null);
      notify((err as Error).message || tt('notify.playback-error'), 'err');
    }
  }

  async function startPlayback(index: number) {
    if (project.song.sections.length === 0) {
      notify(tt('notify.section-added'), 'err');
      return;
    }
    const clamped = Math.min(Math.max(index, 0), project.song.sections.length - 1);
    stopPreview();
    setLiveSection(clamped);
    engineRef.current ??= new PlaybackEngine();
    setPlaying(true);
    setLivePos(null);
    try {
      await engineRef.current.start({
        song: project.song,
        cueAudio: audioMap,
        referenceFiles: refFiles,
        startSectionIndex: clamped,
        mix,
        countIn,
        onPosition: (position) => setLivePos(position),
        onEnded: () => {
          setPlaying(false);
          setLivePos(null);
        },
      });
    } catch (err) {
      setPlaying(false);
      setLivePos(null);
      notify((err as Error).message || tt('notify.playback-error'), 'err');
    }
  }

  function goToSection(index: number) {
    if (project.song.sections.length === 0) return;
    const clamped = Math.min(Math.max(index, 0), project.song.sections.length - 1);
    if (playing) {
      void startPlayback(clamped);
    } else {
      setLiveSection(clamped);
      setLivePos(null);
    }
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
    ) {
      return;
    }
    if (event.code === 'Space') {
      // Let a focused button/link use native Space activation.
      if (target && ['BUTTON', 'A'].includes(target.tagName)) return;
      event.preventDefault();
      if (playing) stopPlayback();
      else void startPlayback(liveSection);
    } else if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'n') {
      event.preventDefault();
      goToSection(liveSection + 1);
    } else if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'p') {
      event.preventDefault();
      goToSection(liveSection - 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      stopPlayback();
    }
  });
  useEffect(() => {
    if (mode !== 'live') return;
    const handle = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [mode]);
  function resetPlayback() {
    stopPlayback();
    stopPreview();
    setLiveSection(0);
    setPlayhead(0);
    setMode('editor');
  }

  return {
    mode,
    changeMode,
    playing,
    playhead,
    setPlayhead,
    engineRef,
    startEditorPlayback,
    stopPlayback,
    liveSection,
    setLiveSection,
    livePos,
    countIn,
    setCountIn,
    startPlayback,
    goToSection,
    resetPlayback,
  };
}

export type Playback = ReturnType<typeof usePlayback>;
