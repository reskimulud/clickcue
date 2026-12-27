import { useRehearsal } from './useRehearsal';
import { useSoundCheck } from './useSoundCheck';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { PlaybackError, type PlaybackFailure } from '@/lib/audioDecode';
import { positionAt, type Timeline } from '@/lib/timeline';
import { PlaybackEngine, type PlaybackPosition, type TrackMix } from '@/lib/audio';
import type { Mode, StudioMessages } from '../types';
import type { StudioProject } from './useProject';

export function usePlayback(
  state: StudioProject,
  timeline: Timeline,
  mix: TrackMix,
  { tt, notify }: StudioMessages,
  stopPreview: () => void,
) {
  const { project, audioMap, refFiles } = state;
  const [mode, setMode] = useState<Mode>('editor');
  const [phase, setPhase] = useState<'idle' | 'starting' | 'playing'>('idle');
  const [failure, setFailure] = useState<PlaybackFailure | null>(null);
  const [clickOnly, setClickOnly] = useState(false);
  const playing = phase !== 'idle';
  const request = useRef(0);
  const [liveSection, setLiveSection] = useState(0);
  const [livePos, setLivePos] = useState<PlaybackPosition | null>(null);
  const [countIn, setCountIn] = useState(true);
  const [playhead, setPlayhead] = useState(0);
  const engineRef = useRef<PlaybackEngine | null>(null);

  const rehearsal = useRehearsal(timeline, state.history.project!.song, playing, stopPlayback);
  const checks = useSoundCheck(state, engineRef);
  useEffect(() => {
    engineRef.current?.retainReferences(refFiles);
  }, [refFiles]);
  useEffect(() => {
    engineRef.current?.setMix(mix);
  }, [mix]);
  useEffect(() => {
    const cancel = () => {
      request.current++;
      engineRef.current?.stop();
    };
    const leave = () => {
      cancel();
      setPhase('idle');
      setLivePos(null);
    };
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      cancel();
    };
  }, []);

  // Only clamp after a timeline edit. Finishing playback can land exactly at the end.
  const [previousTimeline, setPreviousTimeline] = useState(timeline);
  if (previousTimeline !== timeline) {
    setPreviousTimeline(timeline);
    setPlayhead((current) => Math.min(Math.max(0, current), timeline.duration));
  }

  function changeMode(next: Mode) {
    if (next === mode) return;
    stopPreview();
    stopPlayback();
    rehearsal.disable();
    setMode(next);
  }

  function stopPlayback() {
    checks.stop();
    request.current++;
    engineRef.current?.stop();
    setPhase('idle');
    setFailure(null);
    setLivePos(null);
  }

  async function play(startSectionIndex: number, startTime?: number, onlyClick = false) {
    if (!project.song.sections.length) {
      notify(tt('notify.section-added'), 'err');
      return;
    }
    const live = startTime === undefined;
    const loop = live ? undefined : rehearsal.loop;
    if (loop) startTime = loop.start;
    checks.stop();
    stopPreview();
    if (live) setLiveSection(startSectionIndex);
    else setPlayhead(startTime!);
    engineRef.current ??= new PlaybackEngine();
    const id = ++request.current;
    let lastSection = startSectionIndex;
    function fail(reason: PlaybackFailure) {
      if (id !== request.current) return;
      if (live) setLiveSection(lastSection);
      setPhase('idle');
      setFailure(reason);
      setLivePos(null);
    }
    setClickOnly(onlyClick);
    setFailure(null);
    setPhase('starting');
    setLivePos(null);
    try {
      await engineRef.current.start({
        song: project.song,
        cueAudio: audioMap,
        referenceFiles: refFiles,
        startSectionIndex,
        startTime,
        loop,
        mix,
        countIn: live && countIn,
        clickOnly: onlyClick,
        onStarted: () => {
          if (id === request.current) setPhase('playing');
        },
        onInterrupted: () => fail({ kind: 'interrupted' }),
        onPosition: (position) => {
          if (id !== request.current) return;
          lastSection = position.sectionIndex;
          if (live) setLivePos(position);
          else setPlayhead(position.time);
        },
        onEnded: () => {
          if (id !== request.current) return;
          setPhase('idle');
          setLivePos(null);
          if (!live) setPlayhead(timeline.duration);
        },
      });
    } catch (err) {
      fail(err instanceof PlaybackError ? err.failure : { kind: 'context' });
    }
  }

  function retry(onlyClick = failure?.kind === 'interrupted' && clickOnly) {
    if (mode === 'live') void play(liveSection, undefined, onlyClick);
    else void play(Math.max(0, positionAt(timeline, playhead).sectionIndex), playhead, onlyClick);
  }

  function toggleEditorPlayback() {
    if (playing) {
      stopPlayback();
      return;
    }
    const total = timeline.duration;
    const from = playhead >= total ? 0 : Math.max(0, playhead);
    void play(Math.max(0, positionAt(timeline, from).sectionIndex), from);
  }

  function startPlayback(index: number) {
    return play(
      Math.max(0, Math.min(index, project.song.sections.length - 1)),
      undefined,
      failure?.kind === 'interrupted' && clickOnly,
    );
  }

  function goToSection(index: number) {
    if (project.song.sections.length === 0) return;
    const clamped = Math.min(Math.max(index, 0), project.song.sections.length - 1);
    if (playing) {
      void play(clamped, undefined, clickOnly);
    } else {
      setFailure(null);
      setLiveSection(clamped);
      setLivePos(null);
    }
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (document.querySelector('dialog[open],[aria-modal="true"]')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      stopPlayback();
      return;
    }
    if (event.repeat && event.code === 'Space') return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
    ) {
      return;
    }
    if (event.code === 'Space') {
      // Let a focused button/link use native Space activation.
      if (target && ['BUTTON', 'A', 'SUMMARY'].includes(target.tagName)) return;
      event.preventDefault();
      if (playing) stopPlayback();
      else void startPlayback(liveSection);
    } else if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'n') {
      event.preventDefault();
      goToSection(liveSection + 1);
    } else if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'p') {
      event.preventDefault();
      goToSection(liveSection - 1);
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
    rehearsal.reset();
    engineRef.current = null;
    stopPreview();
    setLiveSection(0);
    setPlayhead(0);
    setMode('editor');
  }

  return {
    checks,
    rehearsal,
    clickLevel: mix.muted.click ? 0 : mix.clickGain,
    mode,
    changeMode,
    playing,
    status: failure ? (failure.kind === 'interrupted' ? 'interrupted' : 'error') : phase,
    failure,
    retry,
    clickOnly: playing && clickOnly,
    canPlayClick: !mix.muted.click && mix.clickGain > 0,
    playhead,
    setPlayhead,
    engineRef,
    toggleEditorPlayback,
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
