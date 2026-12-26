'use client';

import Link from 'next/link';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { getLocale, setLocale, t, type Locale } from '@/lib/i18n';
import LevelMeter from '@/components/LevelMeter';
import Waveform from '@/components/Waveform';
import Brand from '@/components/Brand';
import LanguageToggle from '@/components/LanguageToggle';
import InfoTooltip from '@/components/InfoTooltip';
import {
  PlaybackEngine,
  type PlaybackPosition,
  type TrackMix,
  type TrackName,
  type TrackMuted,
} from '@/lib/audio';
import {
  buildMcue,
  cleanProject,
  MCUE_EXTENSION,
  parseMcue,
  sanitizeSong,
  sha256Hex,
} from '@/lib/mcue';
import { decodeBase64Duration, decodeReferencePeaks } from '@/lib/reference';
import { syncReferenceScroll } from '@/lib/referenceScroll';
import { idbGet, idbSet } from '@/lib/storage';
import {
  buildTimeline,
  cueBlockWidth,
  cuePositionAt,
  formatTime,
  positionAt,
  snapToBeat,
} from '@/lib/timeline';
import { cueCacheKey, synthesizeCue } from '@/lib/tts';
import { duplicateSection, moveSection } from '@/lib/sections';
import {
  createDefaultProject,
  defaultCue,
  MAX_CUE_CHARS,
  newId,
  type Cue,
  type CueAudio,
  type Project,
  type ReferenceInfo,
  type ReferenceTrack,
  type Section,
} from '@/lib/types';

const SAVE_KEY = 'current';
const BAR_OPTIONS = [2, 3, 4, 5, 6, 7, 9, 12];
const MIN_PX_PER_SECOND = 16;
const MAX_PX_PER_SECOND = 160;
const MAX_REFERENCE_OFFSET = 3600;
const MAX_GAIN = 1.5;
const RULER_HEIGHT = 40;
const CLICK_LANE_HEIGHT = 40;
const DIVIDER_HEIGHT = 20;
const REF_GROUP_HEIGHT = 30;
const REF_ADD_HEIGHT = 60;
const REF_LANE_HEIGHT = 52;
const REF_LIST_MAX_HEIGHT = REF_LANE_HEIGHT * 3;
const CUE_ROW_STEP = 42;
const LANGUAGE_OPTIONS = [
  { value: 'id-ID', label: 'Indonesia (id-ID)' },
  { value: 'en-US', label: 'English US (en-US)' },
  { value: 'en-GB', label: 'English UK (en-GB)' },
];

type Notice = { kind: 'ok' | 'err'; text: string } | null;
type RenderProgress = { done: number; total: number } | null;
type HandlePermission = 'granted' | 'prompt' | 'denied';
type Selection =
  | { kind: 'cue'; id: string }
  | { kind: 'section'; id: string }
  | { kind: 'reference'; id: string | null }
  | null;
const UNMUTED: TrackMuted = { click: false, cue: false, references: {} };

function pickAudioFile(): Promise<{ file: File; handle: FileSystemFileHandle | null } | null> {
  const picker = (
    window as unknown as {
      showOpenFilePicker?: (options?: unknown) => Promise<FileSystemFileHandle[]>;
    }
  ).showOpenFilePicker;

  if (picker) {
    return picker({
      multiple: false,
      types: [
        {
          description: 'Audio',
          accept: { 'audio/*': ['.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac'] },
        },
      ],
    })
      .then(async ([handle]) => {
        if (!handle) return null;
        return { file: await handle.getFile(), handle };
      })
      .catch((err: unknown) => {
        if ((err as DOMException | undefined)?.name === 'AbortError') return null;
        return pickWithInput();
      });
  }
  return pickWithInput();
}

function pickWithInput(): Promise<{ file: File; handle: FileSystemFileHandle | null } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'audio/*';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener(
      'change',
      () => {
        const file = input.files?.[0] ?? null;
        input.remove();
        resolve(file ? { file, handle: null } : null);
      },
      { once: true },
    );
    input.addEventListener(
      'cancel',
      () => {
        input.remove();
        resolve(null);
      },
      { once: true },
    );
    input.click();
  });
}

async function fileMatchesReference(file: File, reference: ReferenceInfo): Promise<boolean> {
  if (file.size !== reference.size) return false;
  return (await sha256Hex(await file.arrayBuffer())) === reference.sha256;
}

type PermissionHandle = FileSystemFileHandle & {
  queryPermission?: (options: { mode: 'read' }) => Promise<HandlePermission>;
  requestPermission?: (options: { mode: 'read' }) => Promise<HandlePermission>;
};

async function resolveStoredHandle(
  reference: ReferenceInfo,
  requestPermission: boolean,
): Promise<File | null> {
  try {
    const handle = await idbGet<PermissionHandle>('handles', reference.sha256);
    if (!handle?.queryPermission || !handle.requestPermission) return null;
    let permission = await handle.queryPermission({ mode: 'read' });
    if (permission !== 'granted' && requestPermission) {
      permission = await handle.requestPermission({ mode: 'read' });
    }
    if (permission !== 'granted') return null;
    const file = await handle.getFile();
    return (await fileMatchesReference(file, reference)) ? file : null;
  } catch {
    return null;
  }
}

function downloadBytes(bytes: Uint8Array, filename: string, type: string): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slugify(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'lagu'
  );
}

function numberOr(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function safeGain(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(MAX_GAIN, Math.max(0, parsed));
}

function TrackIcon({ track }: { track: TrackName | 'reference' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {track === 'click' ? (
        <path d="M3 12h3l2-6 4 12 2-6h7" />
      ) : track === 'cue' ? (
        <path d="M4 5h16v11H10l-6 4z" />
      ) : (
        <>
          <path d="M9 18V6l10-2v12" />
          <circle cx="7" cy="18" r="2" />
          <circle cx="17" cy="16" r="2" />
        </>
      )}
    </svg>
  );
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      {muted ? (
        <path d="M17 9l4 6M21 9l-4 6" />
      ) : (
        <path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11" />
      )}
    </svg>
  );
}

type UiIconName =
  | 'trash'
  | 'pencil'
  | 'stopwatch'
  | 'info'
  | 'waveform'
  | 'swap'
  | 'link'
  | 'copy'
  | 'grip'
  | 'chevron';

function UiIcon({ name, size = 14 }: { name: UiIconName; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'trash' ? (
        <>
          <path d="M4 7h16" />
          <path d="M9 7V4h6v3" />
          <path d="M6.5 7l.8 13h9.4l.8-13" />
          <path d="M10 11v5.5M14 11v5.5" />
        </>
      ) : name === 'pencil' ? (
        <>
          <path d="M4 20h4l10.6-10.6a2.1 2.1 0 00-3-3L5 17v3z" />
          <path d="M13.5 6.5l3 3" />
        </>
      ) : name === 'stopwatch' ? (
        <>
          <circle cx="12" cy="13.5" r="7.5" />
          <path d="M12 9.5v4l2.5 1.8" />
          <path d="M9.5 2.5h5" />
          <path d="M12 2.5v3.5" />
        </>
      ) : name === 'info' ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5.5" />
          <path d="M12 7.4h.01" />
        </>
      ) : name === 'waveform' ? (
        <path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4" />
      ) : name === 'swap' ? (
        <>
          <path d="M5 8h13l-3-3" />
          <path d="M19 16H6l3 3" />
        </>
      ) : name === 'copy' ? (
        <>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15V6a2 2 0 012-2h9" />
        </>
      ) : name === 'grip' ? (
        <path d="M5 7h14M5 12h14M5 17h14" />
      ) : name === 'chevron' ? (
        <path d="M6 9l6 6 6-6" />
      ) : (
        <>
          <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.4 1.4" />
          <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.4-1.4" />
        </>
      )}
    </svg>
  );
}

function rangeFill(value: number, min: number, max: number): CSSProperties {
  const percent = ((value - min) / (max - min)) * 100;
  return { '--fill': `${Math.min(100, Math.max(0, percent))}%` } as CSSProperties;
}

export default function StudioClient() {
  const [project, setProject] = useState<Project | null>(null);
  const [audioMap, setAudioMap] = useState<Record<string, CueAudio>>({});
  const [refFiles, setRefFiles] = useState<Record<string, File>>({});
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<'editor' | 'live'>('editor');
  const [notice, setNotice] = useState<Notice>(null);
  const [rendering, setRendering] = useState<RenderProgress>(null);
  const [refBusy, setRefBusy] = useState(false);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [liveSection, setLiveSection] = useState(0);
  const [livePos, setLivePos] = useState<PlaybackPosition | null>(null);
  const [countIn, setCountIn] = useState(true);
  const [selection, setSelection] = useState<Selection>(null);
  const [muted, setMuted] = useState<TrackMuted>(UNMUTED);
  const [cueDurations, setCueDurations] = useState<Record<string, number>>({});
  const [playhead, setPlayhead] = useState(0);
  const [pxPerSecond, setPxPerSecond] = useState(40);
  const [snapReference, setSnapReference] = useState(true);
  const [dragSectionId, setDragSectionId] = useState<string | null>(null);
  const [openSectionCard, setOpenSectionCard] = useState<'order' | 'detail' | null>('detail');
  const [waveforms, setWaveforms] = useState<Record<string, { duration: number; peaks: number[] }>>(
    {},
  );
  const [waveformBusy, setWaveformBusy] = useState<Record<string, boolean>>({});

  const [locale, setLocaleState] = useState<Locale>('en');
  const tt = (key: string, ...args: unknown[]) => t(key, locale, ...args);
  useEffect(() => {
    setLocaleState(getLocale());
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const setAppLocale = (next: Locale) => {
    setLocaleState(next);
    setLocale(next);
  };

  const engineRef = useRef<PlaybackEngine | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const mcueInputRef = useRef<HTMLInputElement | null>(null);
  const arrangeScrollRef = useRef<HTMLDivElement | null>(null);
  const refHeadsScrollRef = useRef<HTMLDivElement | null>(null);
  const refLanesScrollRef = useRef<HTMLDivElement | null>(null);
  const sectionListRef = useRef<HTMLUListElement | null>(null);
  const waveformDoneRef = useRef<Set<string>>(new Set());
  const waveformPendingRef = useRef<Set<string>>(new Set());
  const sectionItemRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const sectionDragRef = useRef<{ id: string; pointerId: number } | null>(null);
  const pendingDurationsRef = useRef<Set<string>>(new Set());
  const cueDragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startTime: number;
  } | null>(null);
  const refDragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startOffset: number;
  } | null>(null);
  const referenceTracks = project?.song.references ?? [];
  const mix: TrackMix = {
    clickGain: safeGain(project?.song.clickGain, 1),
    cueGain: safeGain(project?.song.cueGain, 1),
    referenceGains: Object.fromEntries(
      referenceTracks.map((track) => [track.sha256, safeGain(track.gain, 0.7)]),
    ),
    muted,
  };

  function notify(text: string, kind: 'ok' | 'err' = 'ok') {
    setNotice({ kind, text });
  }

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.kind === 'err' ? 8000 : 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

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
      setProject(cleaned);
      setAudioMap(restored);
      setReady(true);

      const resolved: Record<string, File> = {};
      await Promise.all(
        cleaned.song.references.map(async (track) => {
          const file = await resolveStoredHandle(track, false);
          if (file) resolved[track.sha256] = file;
        }),
      );
      if (!cancelled) setRefFiles(resolved);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Autosave project metadata; cue audio stays in its own cache store.
  useEffect(() => {
    if (!ready || !project) return;
    const timer = window.setTimeout(() => {
      const clean = cleanProject(project, audioMap);
      idbSet('kv', SAVE_KEY, clean).catch(() => undefined);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [ready, project, audioMap]);

  // Waveform peaks live in memory only; audio files stay local. Cache is keyed by sha256.
  useEffect(() => {
    for (const track of project?.song.references ?? []) {
      const { sha256 } = track;
      const file = refFiles[sha256];
      if (!file || waveformDoneRef.current.has(sha256) || waveformPendingRef.current.has(sha256)) {
        continue;
      }
      waveformPendingRef.current.add(sha256);
      setWaveformBusy((prev) => ({ ...prev, [sha256]: true }));
      decodeReferencePeaks(file)
        .then((result) => {
          waveformDoneRef.current.add(sha256);
          setWaveforms((prev) => ({ ...prev, [sha256]: result }));
        })
        .catch(() => undefined)
        .finally(() => {
          waveformPendingRef.current.delete(sha256);
          setWaveformBusy((prev) => {
            const next = { ...prev };
            delete next[sha256];
            return next;
          });
        });
    }
  }, [project?.song.references, refFiles]);

  // Cue durations live in memory only and drive timeline block widths.
  useEffect(() => {
    for (const [key, item] of Object.entries(audioMap)) {
      if (cueDurations[key] !== undefined || pendingDurationsRef.current.has(key)) continue;
      if (!item?.base64) continue;
      pendingDurationsRef.current.add(key);
      // shortcut: failed decodes are retried only on next audioMap change; width falls back to text.
      decodeBase64Duration(item.base64)
        .then((duration) => {
          if (!Number.isFinite(duration) || duration <= 0) return;
          setCueDurations((prev) =>
            prev[key] === undefined ? { ...prev, [key]: duration } : prev,
          );
        })
        .catch(() => undefined)
        .finally(() => pendingDurationsRef.current.delete(key));
    }
  }, [audioMap, cueDurations]);

  // Live volume/mute changes update the active engine buses without restarting playback.
  useEffect(() => {
    engineRef.current?.setMix({
      clickGain: safeGain(project?.song.clickGain, 1),
      cueGain: safeGain(project?.song.cueGain, 1),
      referenceGains: Object.fromEntries(
        (project?.song.references ?? []).map((track) => [track.sha256, safeGain(track.gain, 0.7)]),
      ),
      muted,
    });
  }, [project?.song.clickGain, project?.song.cueGain, project?.song.references, muted]);

  function setTrackGain(track: TrackName, value: number) {
    if (!Number.isFinite(value)) return;
    const clamped = Math.round(Math.min(MAX_GAIN, Math.max(0, value)) * 100) / 100;
    const key = track === 'click' ? 'clickGain' : 'cueGain';
    updateSong((song) => ({ ...song, [key]: clamped }));
  }

  function setReferenceGain(sha256: string, value: number) {
    if (!Number.isFinite(value)) return;
    const gain = Math.round(Math.min(MAX_GAIN, Math.max(0, value)) * 100) / 100;
    updateSong((song) => ({
      ...song,
      references: song.references.map((track) =>
        track.sha256 === sha256 ? { ...track, gain } : track,
      ),
    }));
  }

  function toggleMute(track: TrackName) {
    setMuted((prev) => ({ ...prev, [track]: !prev[track] }));
  }

  function toggleReferenceMute(sha256: string) {
    setMuted((prev) => ({
      ...prev,
      references: {
        ...prev.references,
        [sha256]: !prev.references[sha256],
      },
    }));
  }

  function updateSong(update: (song: Project['song']) => Project['song']) {
    setProject((prev) => (prev ? { ...prev, song: update(prev.song) } : prev));
  }

  function addSection() {
    const id = newId();
    updateSong((song) => ({
      ...song,
      sections: [
        ...song.sections,
        {
          id,
          name: tt('inspector.section-number', song.sections.length + 1),
          bpm: 120,
          beatsPerBar: 4,
          beatUnit: 4,
          bars: 4,
          subdivision: 1,
        },
      ],
    }));
    setSelection({ kind: 'section', id });
  }

  function updateSection(id: string, patch: Partial<Section>) {
    updateSong((song) => ({
      ...song,
      sections: song.sections.map((section) =>
        section.id === id ? { ...section, ...patch } : section,
      ),
    }));
  }

  function duplicateSectionById(id: string) {
    if (!project) return;
    const result = duplicateSection(project.song, id, tt('inspector.copy-prefix'));
    if (!result) return;
    setProject((prev) => (prev ? { ...prev, song: result.song } : prev));
    setSelection({ kind: 'section', id: result.sectionId });
  }

  function handleSectionDragStart(event: ReactPointerEvent<HTMLButtonElement>, id: string) {
    event.preventDefault();
    event.stopPropagation();
    if (playing) stopPlayback();
    sectionDragRef.current = { id, pointerId: event.pointerId };
    setDragSectionId(id);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // pointer capture is optional; window listeners below still receive moves.
    }
  }

  function handleSectionDragMove(event: Pick<PointerEvent, 'pointerId' | 'clientY'>) {
    const drag = sectionDragRef.current;
    const list = sectionListRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !list) return;
    const items = Array.from(list.children) as HTMLElement[];
    if (items.length === 0) return;
    let target = items.findIndex((item) => {
      const rect = item.getBoundingClientRect();
      return event.clientY >= rect.top && event.clientY <= rect.bottom;
    });
    if (target === -1) {
      const first = items[0]!.getBoundingClientRect();
      const last = items[items.length - 1]!.getBoundingClientRect();
      if (event.clientY < first.top) target = 0;
      else if (event.clientY > last.bottom) target = items.length - 1;
    }
    if (target < 0) return;
    // shortcut: no edge auto-scroll while dragging; add when long lists need it.
    setProject((prev) => {
      if (!prev) return prev;
      const from = prev.song.sections.findIndex((section) => section.id === drag.id);
      if (from < 0 || from === target) return prev;
      const nextSections = moveSection(prev.song.sections, from, target);
      if (nextSections === prev.song.sections) return prev;
      return { ...prev, song: { ...prev.song, sections: nextSections } };
    });
  }

  function handleSectionDragEnd(event: Pick<PointerEvent, 'pointerId'>) {
    if (sectionDragRef.current?.pointerId !== event.pointerId) return;
    sectionDragRef.current = null;
    setDragSectionId(null);
  }

  function removeSection(id: string) {
    const section = project?.song.sections.find((item) => item.id === id);
    if (!section) return;
    const cueCount = project?.song.cues.filter((cue) => cue.sectionId === id).length ?? 0;
    if (
      cueCount > 0 &&
      !window.confirm(tt('notify.remove-section.confirm', section.name, cueCount))
    ) {
      return;
    }
    updateSong((song) => ({
      ...song,
      sections: song.sections.filter((item) => item.id !== id),
      cues: song.cues.filter((cue) => cue.sectionId !== id),
    }));
    setSelection((prev) => {
      if (!prev) return prev;
      if (prev.kind === 'section' && prev.id === id) return null;
      if (
        prev.kind === 'cue' &&
        project?.song.cues.some((cue) => cue.id === prev.id && cue.sectionId === id)
      ) {
        return null;
      }
      return prev;
    });
    setLiveSection((index) =>
      Math.max(0, Math.min(index, (project?.song.sections.length ?? 2) - 2)),
    );
  }

  function addCueAtPlayhead() {
    if (!project || !timeline) return;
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
    let item = baseAudio[key];
    let fromServer = false;
    if (!item) {
      const cached = await idbGet<CueAudio>('tts', key).catch(() => undefined);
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

  async function generateCue(cue: Cue) {
    if (!project || rendering) return;
    setRendering({ done: 0, total: 1 });
    try {
      const result = await renderOne(cue, project, audioMap);
      setProject(result.project);
      setAudioMap(result.audio);
      notify(result.fromServer ? tt('notify.cue-created') : tt('notify.cue-cached'));
    } catch (err) {
      notify((err as Error).message || tt('notify.cue-error'), 'err');
    } finally {
      setRendering(null);
    }
  }

  async function renderAllCues() {
    if (!project || rendering) return;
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

  /** Adds a new reference; when `replaceSha` is set, swaps that track's file instead. */
  async function chooseReferenceFile(replaceSha?: string) {
    if (refBusy) return;
    setRefBusy(true);
    try {
      const picked = await pickAudioFile();
      if (!picked) return;
      const sha256 = await sha256Hex(await picked.file.arrayBuffer());
      const existing = project?.song.references ?? [];
      const target = replaceSha ? existing.find((track) => track.sha256 === replaceSha) : null;
      if (replaceSha && !target) return;
      if (playing) stopPlayback();

      const duplicate = existing.find(
        (track) => track.sha256 === sha256 && track.sha256 !== replaceSha,
      );
      if (duplicate || (target && target.sha256 === sha256)) {
        setRefFiles((prev) => ({ ...prev, [sha256]: picked.file }));
        if (picked.handle) {
          await idbSet('handles', sha256, picked.handle).catch(() => undefined);
        }
        setSelection({ kind: 'reference', id: sha256 });
        notify(tt(duplicate ? 'notify.reference-already-added' : 'notify.reference-connected'));
        return;
      }

      const track: ReferenceTrack = {
        name: picked.file.name,
        size: picked.file.size,
        sha256,
        gain: target?.gain ?? 0.7,
        offset: 0,
      };
      updateSong((song) => ({
        ...song,
        references: target
          ? song.references.map((item) => (item.sha256 === target.sha256 ? track : item))
          : [...song.references, track],
      }));
      setRefFiles((prev) => {
        const next = { ...prev };
        if (target) delete next[target.sha256];
        next[sha256] = picked.file;
        return next;
      });
      if (target) {
        setMuted((prev) => {
          if (!(target.sha256 in prev.references)) return prev;
          const references = { ...prev.references };
          delete references[target.sha256];
          return { ...prev, references };
        });
      }
      setSelection({ kind: 'reference', id: sha256 });
      if (picked.handle) await idbSet('handles', sha256, picked.handle).catch(() => undefined);
      notify(tt('notify.reference-connected'));
    } catch (err) {
      notify((err as Error).message || tt('notify.reference-choose-error'), 'err');
    } finally {
      setRefBusy(false);
    }
  }

  async function linkReference(sha256: string) {
    const reference = project?.song.references.find((track) => track.sha256 === sha256);
    if (!reference || refBusy) return;
    setRefBusy(true);
    try {
      const fromHandle = await resolveStoredHandle(reference, true);
      if (fromHandle) {
        setRefFiles((prev) => ({ ...prev, [sha256]: fromHandle }));
        setSelection({ kind: 'reference', id: sha256 });
        notify(tt('notify.reference-connected'));
        return;
      }
      const picked = await pickAudioFile();
      if (!picked) return;
      if (!(await fileMatchesReference(picked.file, reference))) {
        notify(tt('notify.reference-file-mismatch'), 'err');
        return;
      }
      setRefFiles((prev) => ({ ...prev, [sha256]: picked.file }));
      setSelection({ kind: 'reference', id: sha256 });
      if (picked.handle) {
        await idbSet('handles', reference.sha256, picked.handle).catch(() => undefined);
      }
      notify(tt('notify.reference-connected'));
    } catch (err) {
      notify((err as Error).message || tt('notify.reference-link-error'), 'err');
    } finally {
      setRefBusy(false);
    }
  }

  function removeReference(sha256: string) {
    if (!window.confirm(tt('notify.remove-reference.confirm'))) return;
    if (playing) stopPlayback();
    updateSong((song) => ({
      ...song,
      references: song.references.filter((track) => track.sha256 !== sha256),
    }));
    setRefFiles((prev) => {
      const next = { ...prev };
      delete next[sha256];
      return next;
    });
    setMuted((prev) => {
      const references = { ...prev.references };
      delete references[sha256];
      return { ...prev, references };
    });
    setSelection({ kind: 'reference', id: null });
  }

  function setReferenceOffset(sha256: string, value: number) {
    if (!project || !Number.isFinite(value)) return;
    const clamped =
      Math.round(Math.min(MAX_REFERENCE_OFFSET, Math.max(-MAX_REFERENCE_OFFSET, value)) * 1000) /
      1000;
    if (playing) stopPlayback();
    updateSong((song) => ({
      ...song,
      references: song.references.map((track) =>
        track.sha256 === sha256 ? { ...track, offset: clamped || 0 } : track,
      ),
    }));
  }

  function stopPlayback() {
    engineRef.current?.stop();
    setPlaying(false);
    setLivePos(null);
  }

  async function startEditorPlayback() {
    if (!project || !timeline) return;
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

  function newProject() {
    if (!window.confirm(tt('notify.new-project.confirm'))) {
      return;
    }
    stopPlayback();
    stopPreview();
    setProject(createDefaultProject(locale));
    setAudioMap({});
    setRefFiles({});
    setLiveSection(0);
    setSelection(null);
    setMuted(UNMUTED);
    setPlayhead(0);
    setMode('editor');
    notify(tt('notify.new-project.created'));
  }

  function saveMcue() {
    if (!project) return;
    const bytes = buildMcue(project, audioMap);
    downloadBytes(bytes, `${slugify(project.song.title)}${MCUE_EXTENSION}`, 'application/zip');
    notify(tt('notify.project-saved'));
  }

  async function openMcueFile(file: File) {
    try {
      const bundle = parseMcue(new Uint8Array(await file.arrayBuffer()));
      stopPlayback();
      stopPreview();
      setProject(bundle.project);
      setAudioMap(bundle.audio);
      setRefFiles({});
      setLiveSection(0);
      setSelection(null);
      setMuted(UNMUTED);
      setPlayhead(0);
      setMode('editor');
      await Promise.all(
        Object.entries(bundle.audio).map(([key, item]) =>
          idbSet('tts', key, item).catch(() => undefined),
        ),
      );
      const resolved: Record<string, File> = {};
      await Promise.all(
        bundle.project.song.references.map(async (track) => {
          const file = await resolveStoredHandle(track, false);
          if (file) resolved[track.sha256] = file;
        }),
      );
      setRefFiles(resolved);
      notify(tt('notify.project-opened'));
    } catch (err) {
      notify((err as Error).message || tt('notify.project-open-error'));
    }
  }

  async function startPlayback(index: number) {
    if (!project) return;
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
    if (!project || project.song.sections.length === 0) return;
    const clamped = Math.min(Math.max(index, 0), project.song.sections.length - 1);
    if (playing) {
      void startPlayback(clamped);
    } else {
      setLiveSection(clamped);
      setLivePos(null);
    }
  }

  // Keep the selected section visible in the arrange list.
  useEffect(() => {
    if (openSectionCard !== 'order' || selection?.kind !== 'section') return;
    sectionItemRefs.current[selection.id]?.scrollIntoView({ block: 'nearest' });
  }, [selection, openSectionCard]);

  useEffect(() => {
    if (!dragSectionId) return;
    const onMove = (event: PointerEvent) => handleSectionDragMove(event);
    const onEnd = (event: PointerEvent) => handleSectionDragEnd(event);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [dragSectionId]);

  useEffect(() => {
    if (previewAudioRef.current) stopPreview();
    engineRef.current?.stop();
    setPlaying(false);
    setLivePos(null);
  }, [mode]);

  useEffect(() => {
    return () => {
      engineRef.current?.stop();
      previewAudioRef.current?.pause();
    };
  }, []);

  useEffect(() => {
    if (mode !== 'live' || !project) return;
    const onKeyDown = (event: KeyboardEvent) => {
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
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, playing, liveSection, project, audioMap, refFiles, countIn]);

  function handleRulerClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (!project || !timeline || timeline.spans.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const raw = (event.clientX - rect.left) / pxPerSecond;
    const snapped = Math.min(
      Math.max(0, snapToBeat(timeline, raw)),
      Math.max(0, timeline.duration - 1e-6),
    );
    if (playing) stopPlayback();
    setPlayhead(snapped);
    const pos = positionAt(timeline, snapped);
    const section = project.song.sections[pos.sectionIndex];
    if (section) setSelection({ kind: 'section', id: section.id });
  }

  function handleCuePointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    cue: Cue,
    time: number,
  ) {
    event.stopPropagation();
    if (playing) stopPlayback();
    setSelection({ kind: 'cue', id: cue.id });
    event.currentTarget.setPointerCapture(event.pointerId);
    cueDragRef.current = {
      id: cue.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startTime: time,
    };
  }

  function handleCuePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = cueDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !timeline) return;
    const time = drag.startTime + (event.clientX - drag.startX) / pxPerSecond;
    const pos = cuePositionAt(timeline, time);
    if (!pos) return;
    updateCue(drag.id, { sectionId: pos.sectionId, bar: pos.bar, beat: pos.beat });
  }

  function handleCuePointerEnd(event: ReactPointerEvent<HTMLButtonElement>) {
    if (cueDragRef.current?.pointerId === event.pointerId) cueDragRef.current = null;
  }

  function handleRefPointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    track: ReferenceTrack,
  ) {
    if (playing) stopPlayback();
    setSelection({ kind: 'reference', id: track.sha256 });
    event.currentTarget.setPointerCapture(event.pointerId);
    refDragRef.current = {
      id: track.sha256,
      pointerId: event.pointerId,
      startX: event.clientX,
      startOffset: track.offset,
    };
  }

  function handleRefPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = refDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    let next = drag.startOffset + (event.clientX - drag.startX) / pxPerSecond;
    if (snapReference && timeline) next = snapToBeat(timeline, next);
    setReferenceOffset(drag.id, next);
  }

  function handleRefPointerEnd(event: ReactPointerEvent<HTMLButtonElement>) {
    if (refDragRef.current?.pointerId === event.pointerId) refDragRef.current = null;
  }

  const timeline = useMemo(() => (project ? buildTimeline(project.song) : null), [project]);

  useEffect(() => {
    if (!timeline) return;
    const max = Math.max(0, timeline.duration - 1e-6);
    setPlayhead((current) => Math.min(Math.max(0, current), max));
  }, [timeline]);

  useEffect(() => {
    if (mode !== 'editor' || !playing) return;
    const el = arrangeScrollRef.current;
    if (!el) return;
    const x = playhead * pxPerSecond;
    if (x < el.scrollLeft + 32 || x > el.scrollLeft + el.clientWidth - 48) {
      el.scrollLeft = Math.max(0, x - el.clientWidth * 0.25);
    }
  }, [mode, playing, playhead, pxPerSecond]);

  const sections = project?.song.sections ?? [];
  const totalDuration = timeline?.duration ?? 0;
  const selectedSectionIndex = Math.min(liveSection, Math.max(0, sections.length - 1));
  const displaySectionIndex = timeline
    ? (livePos?.sectionIndex ?? selectedSectionIndex)
    : selectedSectionIndex;
  const displaySpan = timeline?.spans[displaySectionIndex];
  const nextCue = useMemo(() => {
    if (!timeline) return null;
    const fromTime = livePos
      ? livePos.time + 0.02
      : (timeline.spans[selectedSectionIndex]?.start ?? 0);
    return timeline.cues.find((entry) => entry.time >= fromTime) ?? null;
  }, [timeline, livePos, selectedSectionIndex]);
  const missingCues = (project?.song.cues ?? []).filter((cue) => cue.text.trim() && !hasAudio(cue));
  const sectionName = (sectionId: string) =>
    project?.song.sections.find((section) => section.id === sectionId)?.name ??
    tt('inspector.section');

  if (!ready || !project) {
    return (
      <main className="studio-loading">
        <p>{tt('studio.loading')}</p>
      </main>
    );
  }

  const references = project.song.references;
  const connectedReferences = references.filter((track) => refFiles[track.sha256]).length;
  const referenceEnd = references.reduce(
    (end, track) => Math.max(end, track.offset + (waveforms[track.sha256]?.duration ?? 0)),
    0,
  );

  const cueItems: Array<{
    time: number;
    cue: Cue;
    left: number;
    width: number;
    row: number;
  }> = [];
  const cueRowEnds: number[] = [];
  for (const entry of timeline?.cues ?? []) {
    const text = entry.cue.text.trim() || tt('arrange.cue-empty-placeholder');
    const duration = entry.cue.audioKey ? cueDurations[entry.cue.audioKey] : undefined;
    const width = cueBlockWidth(text, duration, pxPerSecond);
    const left = entry.time * pxPerSecond;
    let row = cueRowEnds.findIndex((end) => left >= end + 6);
    if (row === -1) {
      row = cueRowEnds.length;
      cueRowEnds.push(0);
    }
    cueRowEnds[row] = left + width;
    cueItems.push({ time: entry.time, cue: entry.cue, left, width, row });
  }
  const cueLaneHeight = Math.max(1, cueRowEnds.length) * CUE_ROW_STEP + 6;
  const fixedTrackHeight =
    RULER_HEIGHT +
    CLICK_LANE_HEIGHT +
    cueLaneHeight +
    DIVIDER_HEIGHT +
    REF_GROUP_HEIGHT +
    REF_ADD_HEIGHT;
  const refListHeight = Math.min(
    REF_LIST_MAX_HEIGHT,
    Math.max(1, references.length) * REF_LANE_HEIGHT,
  );
  const cueEndPx = cueItems.reduce((end, item) => Math.max(end, item.left + item.width), 0);
  const contentWidth = Math.max(
    320,
    Math.max(totalDuration * pxPerSecond, referenceEnd * pxPerSecond, cueEndPx) + 80,
  );
  const playheadLeft = Math.min(playhead, totalDuration) * pxPerSecond;

  const selectedCue =
    selection?.kind === 'cue'
      ? (project.song.cues.find((cue) => cue.id === selection.id) ?? null)
      : null;
  const selectedCueSection = selectedCue
    ? (sections.find((section) => section.id === selectedCue.sectionId) ?? null)
    : null;
  const selectedSection =
    selection?.kind === 'section'
      ? (sections.find((section) => section.id === selection.id) ?? null)
      : null;
  const selectedSectionIndexInSong = selectedSection
    ? sections.findIndex((section) => section.id === selectedSection.id)
    : -1;
  const selectedSectionDuration = selectedSection
    ? (timeline?.spans[selectedSectionIndexInSong]?.duration ?? 0)
    : 0;
  const showReferenceCard = selection?.kind === 'reference';
  const selectedRef =
    selection?.kind === 'reference' && selection.id
      ? (references.find((track) => track.sha256 === selection.id) ?? null)
      : null;
  const refConnected = Boolean(selectedRef && refFiles[selectedRef.sha256]);
  const selectedRefOffset = selectedRef?.offset ?? 0;
  const selectedRefGain = safeGain(selectedRef?.gain, 0.7);

  return (
    <main className="studio">
      <header className="studio-header">
        <div className="studio-brand">
          <Brand locale={locale} />
          <div className="studio-tabs" role="tablist" aria-label={tt('aria.studio-mode')}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'editor'}
              className={mode === 'editor' ? 'active' : ''}
              onClick={() => setMode('editor')}
            >
              {tt('studio.editor')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'live'}
              className={mode === 'live' ? 'active' : ''}
              onClick={() => setMode('live')}
            >
              {tt('studio.live-mode')}
            </button>
          </div>
        </div>
        <div className="studio-top-actions">
          <Link
            className="studio-help"
            href="/tutorial"
            target="_blank"
            rel="noopener"
            aria-label={tt('nav.tutorial')}
            title={tt('nav.tutorial')}
          >
            ?
          </Link>
          <LanguageToggle locale={locale} onChange={setAppLocale} label={tt('studio.language')} />
        </div>
      </header>

      {notice ? (
        <div className={`notice ${notice.kind}`} role="status" aria-live="polite">
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={tt('aria.close-notification')}
          >
            ×
          </button>
        </div>
      ) : null}

      {mode === 'editor' ? (
        <div className="editor">
          <div className="project-bar">
            <label className="field project-title">
              <span>{tt('project.title-label')}</span>
              <input
                value={project.song.title}
                onChange={(event) => updateSong((song) => ({ ...song, title: event.target.value }))}
                placeholder={tt('project.title-placeholder')}
                maxLength={120}
              />
            </label>
            <div className="project-actions">
              <div className="project-actions-buttons">
                <button type="button" className="btn subtle" onClick={newProject}>
                  {tt('studio.new-project')}
                </button>
                <button
                  type="button"
                  className="btn subtle"
                  onClick={() => mcueInputRef.current?.click()}
                  disabled={rendering !== null}
                >
                  {tt('studio.open')}
                </button>
                <button
                  type="button"
                  className="btn primary"
                  onClick={saveMcue}
                  disabled={rendering !== null}
                >
                  {tt('studio.save')}
                </button>
                <input
                  ref={mcueInputRef}
                  type="file"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) void openMcueFile(file);
                  }}
                />
              </div>
              <div className="song-meta">
                <span>
                  {tt(
                    'project.sections-count',
                    sections.length,
                    formatTime(totalDuration),
                    project.song.cues.length,
                  )}
                  <InfoTooltip text={tt('tooltip.output')} label={tt('tooltip.info')} />
                </span>
              </div>
            </div>
          </div>

          <div className="editor-workspace">
            <section className="panel arrange-panel" aria-label={tt('aria.arrangement')}>
              <div className="transport">
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => void startEditorPlayback()}
                  disabled={sections.length === 0 || rendering !== null}
                >
                  {playing ? (
                    <>
                      <svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        aria-hidden="true"
                        fill="currentColor"
                      >
                        <rect x="7" y="7" width="10" height="10" rx="2" />
                      </svg>
                      {tt('transport.stop')}
                    </>
                  ) : (
                    <>
                      <svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        aria-hidden="true"
                        fill="currentColor"
                      >
                        <path d="M8 5.5v13l11-6.5z" />
                      </svg>
                      {tt('transport.play')}
                    </>
                  )}
                </button>
                <span className="transport-time" aria-live="off">
                  {formatTime(playhead)} / {formatTime(totalDuration)}
                </span>
                <span className="pill">{tt('transport.cue-count', project.song.cues.length)}</span>
                <div className="transport-tools">
                  <button type="button" className="btn subtle small" onClick={addSection}>
                    {tt('transport.add-section')}
                  </button>
                  <button type="button" className="btn subtle small" onClick={addCueAtPlayhead}>
                    {tt('transport.add-cue')}
                  </button>
                  <button
                    type="button"
                    className="btn subtle small"
                    onClick={() => void renderAllCues()}
                    disabled={rendering !== null || project.song.cues.length === 0}
                  >
                    {rendering
                      ? tt('transport.rendering', rendering.done, rendering.total)
                      : tt('transport.render-all')}
                  </button>
                  <label className="zoom-control">
                    <span>{tt('transport.zoom')}</span>
                    <input
                      type="range"
                      min={MIN_PX_PER_SECOND}
                      max={MAX_PX_PER_SECOND}
                      step={4}
                      value={pxPerSecond}
                      style={rangeFill(pxPerSecond, MIN_PX_PER_SECOND, MAX_PX_PER_SECOND)}
                      onChange={(event) => setPxPerSecond(Number(event.target.value))}
                      aria-label={tt('aria.zoom')}
                    />
                  </label>
                  <InfoTooltip text={tt('tooltip.timeline')} label={tt('tooltip.info')} />
                </div>
              </div>

              <div
                className="arrange-grid"
                style={
                  {
                    '--fixed-track-height': `${fixedTrackHeight}px`,
                    '--ref-lane-height': `${REF_LANE_HEIGHT}px`,
                    '--ref-list-height': `${refListHeight}px`,
                  } as CSSProperties
                }
              >
                <div className="track-heads">
                  <div className="track-head ruler-head" style={{ height: RULER_HEIGHT }}>
                    <span className="track-label">{tt('arrange.ruler-title')}</span>
                  </div>
                  {(
                    [
                      {
                        name: 'click',
                        label: tt('arrange.track.click'),
                        title: tt('arrange.track.click-title'),
                        height: CLICK_LANE_HEIGHT,
                      },
                      {
                        name: 'cue',
                        label: tt('arrange.track.cue'),
                        title: tt('arrange.track.cue-title'),
                        height: cueLaneHeight,
                      },
                    ] as const
                  ).map((track) => {
                    const gain =
                      track.name === 'click'
                        ? safeGain(project.song.clickGain, 1)
                        : safeGain(project.song.cueGain, 1);
                    const isMuted = Boolean(muted[track.name]);
                    const muteLabel = `${isMuted ? tt('arrange.unmute') : tt('arrange.mute')} ${track.title}`;
                    const volumeLabel = tt('arrange.volume', track.title, Math.round(gain * 100));
                    return (
                      <div
                        key={track.name}
                        className={`track-head track-head-mix track-head-${track.name} ${isMuted ? 'is-muted' : ''}`}
                        style={{ height: track.height }}
                        title={track.title}
                      >
                        <span className="track-label" aria-hidden="true">
                          <TrackIcon track={track.name} />
                          <span className="track-micro">{track.label}</span>
                        </span>
                        <button
                          type="button"
                          className="mute-btn"
                          onClick={() => toggleMute(track.name)}
                          aria-pressed={isMuted}
                          aria-label={muteLabel}
                          title={muteLabel}
                        >
                          <SpeakerIcon muted={isMuted} />
                        </button>
                        <input
                          type="range"
                          className="track-gain"
                          min={0}
                          max={MAX_GAIN}
                          step={0.05}
                          value={gain}
                          style={rangeFill(gain, 0, MAX_GAIN)}
                          onChange={(event) => setTrackGain(track.name, Number(event.target.value))}
                          aria-label={volumeLabel}
                          title={volumeLabel}
                        />
                        <LevelMeter engineRef={engineRef} source={track.name} active={playing} />
                      </div>
                    );
                  })}

                  <div
                    className="track-divider"
                    style={{ height: DIVIDER_HEIGHT }}
                    aria-hidden="true"
                  />

                  <div className="track-head ref-group-head" style={{ height: REF_GROUP_HEIGHT }}>
                    <span className="track-label">
                      <TrackIcon track="reference" />
                      <span className="track-micro">{tt('arrange.track.reference')}</span>
                    </span>
                    <span className="ref-count">{references.length}</span>
                  </div>

                  <div
                    className="ref-heads-scroll"
                    ref={refHeadsScrollRef}
                    onScroll={(event) =>
                      syncReferenceScroll(event.currentTarget, refLanesScrollRef.current)
                    }
                  >
                    {references.map((track, index) => {
                      const gain = safeGain(track.gain, 0.7);
                      const isMuted = Boolean(muted.references[track.sha256]);
                      const title = `${tt('arrange.track.reference-index', index + 1)} · ${track.name}`;
                      const muteLabel = `${isMuted ? tt('arrange.unmute') : tt('arrange.mute')} ${title}`;
                      const volumeLabel = tt('arrange.volume', title, Math.round(gain * 100));
                      return (
                        <div
                          key={track.sha256}
                          className={`track-head track-head-mix ref-track-head ${isMuted ? 'is-muted' : ''}`}
                          style={{ height: REF_LANE_HEIGHT }}
                          title={title}
                        >
                          <span className="track-label" aria-hidden="true">
                            <TrackIcon track="reference" />
                            <span className="track-micro">
                              {tt('arrange.track.reference-index', index + 1)}
                            </span>
                          </span>
                          <button
                            type="button"
                            className="mute-btn"
                            onClick={() => toggleReferenceMute(track.sha256)}
                            aria-pressed={isMuted}
                            aria-label={muteLabel}
                            title={muteLabel}
                          >
                            <SpeakerIcon muted={isMuted} />
                          </button>
                          <input
                            type="range"
                            className="track-gain"
                            min={0}
                            max={MAX_GAIN}
                            step={0.05}
                            value={gain}
                            style={rangeFill(gain, 0, MAX_GAIN)}
                            onChange={(event) =>
                              setReferenceGain(track.sha256, Number(event.target.value))
                            }
                            aria-label={volumeLabel}
                            title={volumeLabel}
                          />
                          <LevelMeter
                            engineRef={engineRef}
                            source={`reference:${track.sha256}`}
                            active={playing}
                          />
                        </div>
                      );
                    })}
                    {references.length === 0 ? (
                      <div
                        className="track-head ref-ghost-head"
                        style={{ height: REF_LANE_HEIGHT }}
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>

                  <div className="track-head ref-add-row" style={{ height: REF_ADD_HEIGHT }}>
                    <button
                      type="button"
                      className="btn subtle small ref-add-btn"
                      onClick={() => void chooseReferenceFile()}
                      disabled={refBusy}
                      title={tt('arrange.add-reference')}
                    >
                      {refBusy ? tt('inspector.reading-file') : tt('arrange.add-reference')}
                    </button>
                  </div>
                </div>

                <div className="arrange-scroll" ref={arrangeScrollRef}>
                  <div className="arrange-content" style={{ width: contentWidth }}>
                    <div
                      className="arrange-ruler"
                      style={{ height: RULER_HEIGHT }}
                      onClick={handleRulerClick}
                      title={tt('arrange.ruler-click')}
                    >
                      {timeline?.spans.map((span, index) => {
                        const left = span.start * pxPerSecond;
                        const width = Math.max(1, span.duration * pxPerSecond);
                        const barWidth = span.section.beatsPerBar * span.beatDuration * pxPerSecond;
                        const step =
                          barWidth >= 24 ? 1 : Math.max(1, Math.ceil(24 / Math.max(barWidth, 1)));
                        const bars: number[] = [];
                        for (let bar = 1; bar <= span.section.bars; bar += step) bars.push(bar);
                        return (
                          <div
                            key={span.section.id}
                            className={`ruler-section ${
                              selection?.kind === 'section' && selection.id === span.section.id
                                ? 'active'
                                : ''
                            }`}
                            style={{ left, width }}
                          >
                            <span className="ruler-section-name">
                              {index + 1}. {span.section.name || tt('inspector.section')}
                            </span>
                            {bars.map((bar) => (
                              <span
                                key={bar}
                                className="ruler-bar-label"
                                style={{ left: (bar - 1) * barWidth }}
                              >
                                {bar}
                              </span>
                            ))}
                          </div>
                        );
                      })}
                    </div>

                    <div
                      className="arrange-lane click-lane"
                      role="img"
                      style={{ height: CLICK_LANE_HEIGHT }}
                      aria-label={tt('aria.click-pattern')}
                    >
                      {timeline?.spans.map((span) => {
                        const beatWidth = span.beatDuration * pxPerSecond;
                        const barWidth = span.section.beatsPerBar * beatWidth;
                        const layers = [
                          'linear-gradient(to right, rgba(236,72,153,.95) 0 2px, transparent 2px)',
                        ];
                        const sizes = [`${Math.max(1, barWidth)}px 82%`];
                        if (beatWidth >= 3) {
                          layers.push(
                            'linear-gradient(to right, rgba(147,197,253,.6) 0 1.5px, transparent 1.5px)',
                          );
                          sizes.push(`${beatWidth}px 50%`);
                        }
                        if (span.section.subdivision === 2 && beatWidth / 2 >= 3) {
                          layers.push(
                            'linear-gradient(to right, rgba(148,163,184,.45) 0 1px, transparent 1px)',
                          );
                          sizes.push(`${beatWidth / 2}px 28%`);
                        }
                        return (
                          <div
                            key={span.section.id}
                            className="click-section"
                            style={{
                              left: span.start * pxPerSecond,
                              width: Math.max(1, span.duration * pxPerSecond),
                              backgroundImage: layers.join(','),
                              backgroundSize: sizes.join(','),
                            }}
                          />
                        );
                      })}
                    </div>

                    <div
                      className="arrange-lane cue-lane"
                      style={{ height: cueLaneHeight }}
                      aria-label={tt('inspector.cue')}
                      onClick={(event) => {
                        if (event.target === event.currentTarget) setSelection(null);
                      }}
                    >
                      {cueItems.length === 0 ? (
                        <span className="lane-empty">{tt('arrange.cue-empty')}</span>
                      ) : null}
                      {cueItems.map((item) => {
                        const cue = item.cue;
                        const section = sections.find((entry) => entry.id === cue.sectionId);
                        const ready = hasAudio(cue);
                        const cueText = cue.text.trim() || tt('arrange.cue-empty-placeholder');
                        const positionLabel = tt(
                          'arrange.position-label',
                          section?.name || tt('inspector.section'),
                          cue.bar,
                          cue.beat,
                        );
                        return (
                          <button
                            key={cue.id}
                            type="button"
                            className={`cue-block ${
                              selection?.kind === 'cue' && selection.id === cue.id ? 'active' : ''
                            } ${ready ? '' : 'pending'}`}
                            style={{
                              left: item.left,
                              top: 3 + item.row * CUE_ROW_STEP,
                              width: item.width,
                            }}
                            title={`${cueText} — ${positionLabel}`}
                            aria-label={tt('arrange.cue-aria', cueText, positionLabel)}
                            onFocus={() => setSelection({ kind: 'cue', id: cue.id })}
                            onPointerDown={(event) => handleCuePointerDown(event, cue, item.time)}
                            onPointerMove={handleCuePointerMove}
                            onPointerUp={handleCuePointerEnd}
                            onPointerCancel={handleCuePointerEnd}
                          >
                            <span className="cue-block-text">{cueText}</span>
                            <span className="cue-block-meta">
                              {cue.bar}.{cue.beat}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div
                      className="arrange-divider"
                      style={{ height: DIVIDER_HEIGHT }}
                      aria-hidden="true"
                    />
                    <div style={{ height: REF_GROUP_HEIGHT }} aria-hidden="true" />

                    <div
                      className="ref-lanes-scroll"
                      ref={refLanesScrollRef}
                      onScroll={(event) =>
                        syncReferenceScroll(event.currentTarget, refHeadsScrollRef.current)
                      }
                    >
                      {references.length === 0 ? (
                        <div
                          className="arrange-lane ref-lane"
                          style={{ height: REF_LANE_HEIGHT }}
                          aria-label={tt('aria.reference-audio')}
                        >
                          <button
                            type="button"
                            className={`lane-empty-btn ${
                              selection?.kind === 'reference' ? 'active' : ''
                            }`}
                            onClick={() => setSelection({ kind: 'reference', id: null })}
                          >
                            {tt('arrange.reference-empty')}
                          </button>
                        </div>
                      ) : null}

                      {references.map((track) => {
                        const waveformForRef = waveforms[track.sha256] ?? null;
                        const file = refFiles[track.sha256];
                        const active =
                          selection?.kind === 'reference' && selection.id === track.sha256;
                        return (
                          <div
                            key={track.sha256}
                            className="arrange-lane ref-lane"
                            style={{ height: REF_LANE_HEIGHT }}
                            aria-label={tt('aria.reference-audio')}
                            onClick={(event) => {
                              if (event.target === event.currentTarget) {
                                setSelection({ kind: 'reference', id: track.sha256 });
                              }
                            }}
                          >
                            {file ? (
                              <button
                                type="button"
                                className={`ref-block ${active ? 'active' : ''}`}
                                style={{
                                  left: track.offset * pxPerSecond,
                                  width: waveformForRef
                                    ? Math.max(24, waveformForRef.duration * pxPerSecond)
                                    : 220,
                                }}
                                title={tt('aria.reference-block-title')}
                                aria-label={tt('aria.reference-block', track.name)}
                                onFocus={() =>
                                  setSelection({ kind: 'reference', id: track.sha256 })
                                }
                                onPointerDown={(event) => handleRefPointerDown(event, track)}
                                onPointerMove={handleRefPointerMove}
                                onPointerUp={handleRefPointerEnd}
                                onPointerCancel={handleRefPointerEnd}
                              >
                                {waveformForRef ? (
                                  <Waveform peaks={waveformForRef.peaks} />
                                ) : (
                                  <span className="ref-placeholder">
                                    {waveformBusy[track.sha256]
                                      ? tt('arrange.reading-waveform')
                                      : tt('arrange.waveform-unavailable')}
                                  </span>
                                )}
                                <span className="ref-block-label">{track.name}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={`lane-empty-btn ${active ? 'active' : ''}`}
                                onClick={() =>
                                  setSelection({ kind: 'reference', id: track.sha256 })
                                }
                              >
                                {tt('aria.reference-unconnected')}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="playhead" style={{ left: playheadLeft }} aria-hidden="true" />
                  </div>
                </div>

                <div className="master-meter" aria-label={tt('aria.master-level')}>
                  <div className="master-head" style={{ height: RULER_HEIGHT }}>
                    {tt('arrange.master-db')}
                  </div>
                  <div className="master-body">
                    <LevelMeter engineRef={engineRef} source="master" active={playing} vertical />
                    <div className="master-scale" aria-hidden="true">
                      <span>0</span>
                      <span>−12</span>
                      <span>−24</span>
                      <span>−48</span>
                      <span>−60</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="panel inspector" aria-label={tt('aria.project-inspector')}>
              {selectedSection ? (
                <div
                  className={`inspector-card arrange-sections-card${openSectionCard === 'order' ? ' open' : ''}`}
                >
                  <button
                    type="button"
                    className="arrange-toggle"
                    aria-expanded={openSectionCard === 'order'}
                    aria-controls="arrange-section-list"
                    onClick={() =>
                      setOpenSectionCard((open) => (open === 'order' ? null : 'order'))
                    }
                  >
                    <h2>{tt('inspector.section-order')}</h2>
                    <UiIcon name="chevron" size={16} />
                  </button>
                  {openSectionCard === 'order' ? (
                    <ul
                      id="arrange-section-list"
                      className="arrange-section-list"
                      ref={sectionListRef}
                      aria-label={tt('inspector.section-order')}
                    >
                      {sections.map((section) => {
                        const active = section.id === selectedSection.id;
                        const name = section.name || tt('notify.section-empty-name');
                        return (
                          <li
                            key={section.id}
                            ref={(el) => {
                              sectionItemRefs.current[section.id] = el;
                            }}
                            className={`section-order-item${active ? ' active' : ''}${
                              dragSectionId === section.id ? ' dragging' : ''
                            }`}
                          >
                            <button
                              type="button"
                              className="section-drag-handle"
                              aria-label={tt('inspector.drag-section')}
                              title={tt('inspector.drag-section')}
                              onPointerDown={(event) => handleSectionDragStart(event, section.id)}
                            >
                              <UiIcon name="grip" size={16} />
                            </button>
                            <button
                              type="button"
                              className="section-order-name"
                              title={name}
                              aria-current={active ? 'true' : undefined}
                              onClick={() => setSelection({ kind: 'section', id: section.id })}
                            >
                              {name}
                            </button>
                            <button
                              type="button"
                              className="section-copy-btn"
                              aria-label={`${tt('inspector.copy-section')}: ${name}`}
                              title={tt('inspector.copy-section')}
                              onClick={() => duplicateSectionById(section.id)}
                            >
                              <UiIcon name="copy" size={15} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </div>
              ) : null}
              <div
                className={`inspector-card${selectedSection ? ` section-detail-card${openSectionCard === 'detail' ? ' open' : ''}` : ''}`}
              >
                {selectedCue ? (
                  <>
                    <div className="inspector-title">
                      <div>
                        <span className="eyebrow">{tt('inspector.cue')}</span>
                        <h2>
                          {tt(
                            'inspector.cue-position',
                            selectedCueSection?.name || tt('inspector.section'),
                            selectedCue.bar,
                            selectedCue.beat,
                          )}
                        </h2>
                      </div>
                      <span className={`pill ${hasAudio(selectedCue) ? 'ok' : 'warn'}`}>
                        {hasAudio(selectedCue)
                          ? tt('inspector.audio-ready')
                          : tt('inspector.not-rendered')}
                      </span>
                    </div>

                    <div className="inspector-fields">
                      <label className="field">
                        <span>{tt('inspector.section')}</span>
                        <select
                          value={selectedCue.sectionId}
                          onChange={(event) =>
                            updateCue(selectedCue.id, {
                              sectionId: event.target.value,
                              bar: 1,
                              beat: 1,
                            })
                          }
                        >
                          {sections.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name || tt('notify.section-empty-name')}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>{tt('inspector.bar')}</span>
                        <input
                          type="number"
                          min={1}
                          max={selectedCueSection?.bars ?? 1}
                          value={selectedCue.bar}
                          onChange={(event) =>
                            updateCue(selectedCue.id, {
                              bar: Math.min(
                                selectedCueSection?.bars ?? 1,
                                Math.max(1, Math.round(numberOr(event.target.value, 1))),
                              ),
                            })
                          }
                        />
                      </label>
                      <label className="field">
                        <span>{tt('inspector.beat')}</span>
                        <input
                          type="number"
                          min={1}
                          max={selectedCueSection?.beatsPerBar ?? 4}
                          value={selectedCue.beat}
                          onChange={(event) =>
                            updateCue(selectedCue.id, {
                              beat: Math.min(
                                selectedCueSection?.beatsPerBar ?? 4,
                                Math.max(1, Math.round(numberOr(event.target.value, 1))),
                              ),
                            })
                          }
                        />
                      </label>
                    </div>

                    <label className="field">
                      <span>
                        {tt('inspector.cue-text', selectedCue.text.length, MAX_CUE_CHARS)}
                      </span>
                      <textarea
                        rows={3}
                        value={selectedCue.text}
                        maxLength={MAX_CUE_CHARS}
                        placeholder={tt('inspector.cue-placeholder')}
                        onChange={(event) =>
                          updateCue(selectedCue.id, { text: event.target.value })
                        }
                      />
                    </label>

                    <div className="inspector-actions">
                      <button
                        type="button"
                        className="btn primary small"
                        onClick={() => void generateCue(selectedCue)}
                        disabled={rendering !== null || !selectedCue.text.trim()}
                      >
                        {tt('inspector.generate')}
                      </button>
                      <button
                        type="button"
                        className="btn subtle small"
                        onClick={() => previewCue(selectedCue)}
                        disabled={!hasAudio(selectedCue)}
                      >
                        {previewingId === selectedCue.id
                          ? tt('inspector.playing')
                          : tt('inspector.play-cue')}
                      </button>
                      <button
                        type="button"
                        className="btn danger-soft small"
                        onClick={() => removeCue(selectedCue.id)}
                      >
                        <UiIcon name="trash" size={14} />
                        {tt('inspector.delete-cue')}
                      </button>
                    </div>

                    <details className="cue-adv">
                      <summary>{tt('inspector.advanced')}</summary>
                      <div className="cue-adv-grid">
                        <label className="field">
                          <span>{tt('inspector.language')}</span>
                          <select
                            value={selectedCue.languageCode}
                            onChange={(event) =>
                              updateCue(selectedCue.id, { languageCode: event.target.value })
                            }
                          >
                            {LANGUAGE_OPTIONS.some(
                              (option) => option.value === selectedCue.languageCode,
                            ) ? null : (
                              <option value={selectedCue.languageCode}>
                                {selectedCue.languageCode}
                              </option>
                            )}
                            {LANGUAGE_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          <span>{tt('inspector.voice')}</span>
                          <input
                            value={selectedCue.voice}
                            placeholder={tt('inspector.voice-placeholder')}
                            onChange={(event) =>
                              updateCue(selectedCue.id, { voice: event.target.value })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>{tt('inspector.speed', selectedCue.speakingRate.toFixed(2))}</span>
                          <input
                            type="number"
                            min={0.5}
                            max={1.5}
                            step={0.05}
                            value={selectedCue.speakingRate}
                            onChange={(event) =>
                              updateCue(selectedCue.id, {
                                speakingRate: Math.min(
                                  1.5,
                                  Math.max(0.5, numberOr(event.target.value, 1)),
                                ),
                              })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>{tt('inspector.volume', Math.round(selectedCue.gain * 100))}</span>
                          <input
                            type="range"
                            min={0}
                            max={1.5}
                            step={0.05}
                            value={selectedCue.gain}
                            style={rangeFill(selectedCue.gain, 0, 1.5)}
                            onChange={(event) =>
                              updateCue(selectedCue.id, {
                                gain: numberOr(event.target.value, 1),
                              })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>
                            {tt('inspector.pan')} (
                            {selectedCue.pan === 0
                              ? tt('inspector.pan-center')
                              : selectedCue.pan < 0
                                ? tt(
                                    'inspector.pan-left',
                                    Math.round(Math.abs(selectedCue.pan) * 100),
                                  )
                                : tt('inspector.pan-right', Math.round(selectedCue.pan * 100))}
                            )
                          </span>
                          <input
                            type="range"
                            min={-1}
                            max={1}
                            step={0.1}
                            value={selectedCue.pan}
                            style={rangeFill(selectedCue.pan, -1, 1)}
                            onChange={(event) =>
                              updateCue(selectedCue.id, {
                                pan: numberOr(event.target.value, 0),
                              })
                            }
                          />
                        </label>
                      </div>
                    </details>
                  </>
                ) : selectedSection ? (
                  <>
                    <div className="section-card-head">
                      <button
                        type="button"
                        className="section-card-toggle"
                        aria-expanded={openSectionCard === 'detail'}
                        aria-controls="section-detail-body"
                        onClick={() =>
                          setOpenSectionCard((open) => (open === 'detail' ? null : 'detail'))
                        }
                      >
                        <span className="section-toggle-text">
                          <span className="eyebrow">
                            {tt('inspector.section-number', selectedSectionIndexInSong + 1)}
                          </span>
                          <span className="card-title-row">
                            <span className="section-toggle-title">
                              {selectedSection.name || tt('notify.section-empty-name')}
                            </span>
                            <span
                              className="duration-pill"
                              aria-label={tt(
                                'inspector.duration',
                                formatTime(selectedSectionDuration),
                              )}
                            >
                              <UiIcon name="stopwatch" size={13} />
                              {formatTime(selectedSectionDuration)}
                            </span>
                          </span>
                        </span>
                        <UiIcon name="chevron" size={16} />
                      </button>
                      <div className="section-head-actions">
                        <button
                          type="button"
                          className="section-icon-btn copy"
                          onClick={() => duplicateSectionById(selectedSection.id)}
                          aria-label={tt('inspector.copy-section')}
                          title={tt('inspector.copy-section')}
                        >
                          <UiIcon name="copy" size={15} />
                        </button>
                        <button
                          type="button"
                          className="section-icon-btn danger"
                          onClick={() => removeSection(selectedSection.id)}
                          aria-label={tt('inspector.delete-section')}
                          title={tt('inspector.delete-section')}
                        >
                          <UiIcon name="trash" size={15} />
                        </button>
                      </div>
                    </div>

                    {openSectionCard === 'detail' ? (
                      <div id="section-detail-body" className="section-detail-body">
                        <label className="field section-name-field">
                          <span>{tt('inspector.section-name')}</span>
                          <span className="input-with-icon">
                            <input
                              value={selectedSection.name}
                              maxLength={40}
                              onChange={(event) =>
                                updateSection(selectedSection.id, { name: event.target.value })
                              }
                            />
                            <UiIcon name="pencil" size={15} />
                          </span>
                        </label>

                        <div className="section-settings-grid">
                          <div className="field">
                            <label htmlFor="section-bpm">{tt('inspector.bpm')}</label>
                            <div className="stepper">
                              <input
                                id="section-bpm"
                                className="stepper-input"
                                type="number"
                                min={30}
                                max={320}
                                step={1}
                                value={selectedSection.bpm}
                                onChange={(event) =>
                                  updateSection(selectedSection.id, {
                                    bpm: Math.min(
                                      320,
                                      Math.max(30, numberOr(event.target.value, 120)),
                                    ),
                                  })
                                }
                              />
                              <div className="stepper-actions">
                                <button
                                  type="button"
                                  className="stepper-btn"
                                  onClick={() =>
                                    updateSection(selectedSection.id, {
                                      bpm: Math.max(30, selectedSection.bpm - 1),
                                    })
                                  }
                                  aria-label={tt('inspector.bpm-decrease')}
                                >
                                  −
                                </button>
                                <button
                                  type="button"
                                  className="stepper-btn"
                                  onClick={() =>
                                    updateSection(selectedSection.id, {
                                      bpm: Math.min(320, selectedSection.bpm + 1),
                                    })
                                  }
                                  aria-label={tt('inspector.bpm-increase')}
                                >
                                  +
                                </button>
                              </div>
                              <span className="stepper-unit">BPM</span>
                            </div>
                          </div>

                          <div className="field">
                            <span>{tt('inspector.time-signature')}</span>
                            <div className="birama-control">
                              <span className="birama-select">
                                <select
                                  value={selectedSection.beatsPerBar}
                                  onChange={(event) =>
                                    updateSection(selectedSection.id, {
                                      beatsPerBar: numberOr(event.target.value, 4),
                                    })
                                  }
                                  aria-label={tt('inspector.time-signature-numerator')}
                                >
                                  {BAR_OPTIONS.map((option) => (
                                    <option key={option} value={option}>
                                      {option}
                                    </option>
                                  ))}
                                </select>
                              </span>
                              <span className="birama-slash" aria-hidden="true">
                                /
                              </span>
                              <span className="birama-select">
                                <select
                                  value={selectedSection.beatUnit}
                                  onChange={(event) =>
                                    updateSection(selectedSection.id, {
                                      beatUnit: numberOr(event.target.value, 4),
                                    })
                                  }
                                  aria-label={tt('inspector.time-signature-denominator')}
                                >
                                  <option value={4}>4</option>
                                  <option value={8}>8</option>
                                </select>
                              </span>
                            </div>
                          </div>

                          <div className="field">
                            <label htmlFor="section-bars">{tt('inspector.bars')}</label>
                            <div className="stepper">
                              <input
                                id="section-bars"
                                className="stepper-input"
                                type="number"
                                min={1}
                                max={999}
                                step={1}
                                value={selectedSection.bars}
                                onChange={(event) =>
                                  updateSection(selectedSection.id, {
                                    bars: Math.min(
                                      999,
                                      Math.max(1, Math.round(numberOr(event.target.value, 4))),
                                    ),
                                  })
                                }
                              />
                              <div className="stepper-actions">
                                <button
                                  type="button"
                                  className="stepper-btn"
                                  onClick={() =>
                                    updateSection(selectedSection.id, {
                                      bars: Math.max(1, selectedSection.bars - 1),
                                    })
                                  }
                                  aria-label={tt('inspector.bars-decrease')}
                                >
                                  −
                                </button>
                                <button
                                  type="button"
                                  className="stepper-btn"
                                  onClick={() =>
                                    updateSection(selectedSection.id, {
                                      bars: Math.min(999, selectedSection.bars + 1),
                                    })
                                  }
                                  aria-label={tt('inspector.bars-increase')}
                                >
                                  +
                                </button>
                              </div>
                              <span className="stepper-unit">{tt('inspector.bar')}</span>
                            </div>
                          </div>

                          <div className="field">
                            <label htmlFor="section-subdivision">
                              {tt('inspector.subdivision')}
                            </label>
                            <select
                              id="section-subdivision"
                              value={selectedSection.subdivision}
                              onChange={(event) =>
                                updateSection(selectedSection.id, {
                                  subdivision: numberOr(event.target.value, 1) === 2 ? 2 : 1,
                                })
                              }
                            >
                              <option value={1}>{tt('inspector.subdivision-1')}</option>
                              <option value={2}>{tt('inspector.subdivision-2')}</option>
                            </select>
                          </div>
                        </div>

                        <div className="inspector-note plain">
                          <UiIcon name="info" size={15} />
                          <p>{tt('inspector.section-deleted-note')}</p>
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : showReferenceCard ? (
                  <>
                    <div className="inspector-title ref-card-head">
                      <div>
                        <span className="eyebrow">{tt('inspector.audio')}</span>
                        <h2>{tt('inspector.local-reference')}</h2>
                      </div>
                      {selectedRef ? (
                        <span className={`status-pill ${refConnected ? 'ok' : 'warn'}`}>
                          <span className="status-dot" aria-hidden="true" />
                          {refConnected
                            ? tt('inspector.reference-connected')
                            : tt('inspector.reference-disconnected')}
                        </span>
                      ) : null}
                    </div>

                    {selectedRef ? (
                      <div className="ref-file-card">
                        <div className="ref-file-main">
                          <span className="ref-file-icon" aria-hidden="true">
                            <UiIcon name="waveform" size={18} />
                          </span>
                          <div className="ref-file-text">
                            <p className="ref-file-name">
                              <span>{selectedRef.name}</span>
                              <InfoTooltip
                                text={tt(
                                  'inspector.reference-name',
                                  selectedRef.sha256.slice(0, 12),
                                )}
                                label={tt('tooltip.info')}
                              />
                            </p>
                          </div>
                        </div>
                        <div className="ref-file-actions">
                          {!refConnected ? (
                            <button
                              type="button"
                              className="btn primary small ref-connect-btn"
                              onClick={() => void linkReference(selectedRef.sha256)}
                              disabled={refBusy}
                            >
                              <UiIcon name="link" size={14} />
                              {refBusy ? tt('inspector.checking') : tt('inspector.connect-file')}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn subtle small"
                            onClick={() => void chooseReferenceFile(selectedRef.sha256)}
                            disabled={refBusy}
                          >
                            <UiIcon name="swap" size={14} />
                            {tt('inspector.change-file')}
                          </button>
                          <button
                            type="button"
                            className="btn danger-soft small"
                            onClick={() => removeReference(selectedRef.sha256)}
                          >
                            <UiIcon name="trash" size={14} />
                            {tt('inspector.delete')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="ref-file-card ref-file-empty">
                        <div className="ref-file-main">
                          <span className="ref-file-icon" aria-hidden="true">
                            <UiIcon name="waveform" size={18} />
                          </span>
                          <p className="ref-file-meta">{tt('inspector.no-backing-track')}</p>
                        </div>
                        <button
                          type="button"
                          className="btn primary small"
                          onClick={() => void chooseReferenceFile()}
                          disabled={refBusy}
                        >
                          {refBusy
                            ? tt('inspector.reading-file')
                            : tt('inspector.choose-reference')}
                        </button>
                      </div>
                    )}

                    {selectedRef ? (
                      <>
                        <div className="ref-control-group">
                          <span className="group-label">
                            {tt('inspector.offset-label')}
                            <InfoTooltip
                              text={tt('inspector.offset-note')}
                              label={tt('tooltip.info')}
                            />
                          </span>
                          <div className="offset-row">
                            <button
                              type="button"
                              className="btn subtle small"
                              onClick={() =>
                                setReferenceOffset(selectedRef.sha256, selectedRefOffset - 0.01)
                              }
                              aria-label={tt('inspector.offset-earlier')}
                            >
                              {tt('inspector.offset-minus')}
                            </button>
                            <span className="offset-input-wrap">
                              <input
                                key={`${selectedRef.sha256}:${selectedRefOffset}`}
                                type="number"
                                min={-MAX_REFERENCE_OFFSET}
                                max={MAX_REFERENCE_OFFSET}
                                step={0.01}
                                defaultValue={Number(selectedRefOffset.toFixed(3))}
                                aria-label={tt('inspector.offset-label')}
                                onBlur={(event) =>
                                  setReferenceOffset(
                                    selectedRef.sha256,
                                    numberOr(event.target.value, selectedRefOffset),
                                  )
                                }
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') event.currentTarget.blur();
                                }}
                              />
                              <span className="offset-unit" aria-hidden="true">
                                {tt('inspector.offset-unit')}
                              </span>
                            </span>
                            <button
                              type="button"
                              className="btn subtle small"
                              onClick={() =>
                                setReferenceOffset(selectedRef.sha256, selectedRefOffset + 0.01)
                              }
                              aria-label={tt('inspector.offset-later')}
                            >
                              {tt('inspector.offset-plus')}
                            </button>
                            <button
                              type="button"
                              className="btn subtle small"
                              onClick={() => setReferenceOffset(selectedRef.sha256, 0)}
                            >
                              {tt('inspector.offset-reset')}
                            </button>
                          </div>
                        </div>

                        <div className="check-row">
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={snapReference}
                              onChange={(event) => setSnapReference(event.target.checked)}
                            />
                            <span>{tt('inspector.snap')}</span>
                          </label>
                          <InfoTooltip
                            text={tt('inspector.snap-hint')}
                            label={tt('tooltip.info')}
                          />
                        </div>
                      </>
                    ) : null}

                    {selectedRef ? (
                      <div className="ref-volume">
                        <span className="group-label">
                          {tt('inspector.volume-label', Math.round(selectedRefGain * 100))}
                        </span>
                        <div className="volume-row">
                          <span className="volume-icon" aria-hidden="true">
                            <SpeakerIcon muted={false} />
                          </span>
                          <input
                            type="range"
                            className="volume-range"
                            min={0}
                            max={MAX_GAIN}
                            step={0.05}
                            value={selectedRefGain}
                            onChange={(event) =>
                              setReferenceGain(selectedRef.sha256, Number(event.target.value))
                            }
                            aria-label={tt('inspector.volume-aria')}
                            style={rangeFill(selectedRefGain, 0, MAX_GAIN)}
                          />
                          <span className="volume-value">{Math.round(selectedRefGain * 100)}%</span>
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <>
                    <div className="inspector-title">
                      <div>
                        <span className="eyebrow">{tt('inspector.title')}</span>
                        <h2>{tt('inspector.choose-item')}</h2>
                      </div>
                    </div>
                    <p className="hint inspector-empty-hint">
                      {tt('inspector.choose-item-body')}
                      <InfoTooltip text={tt('tooltip.inspector')} label={tt('tooltip.info')} />
                    </p>
                  </>
                )}
              </div>
            </section>
          </div>
        </div>
      ) : (
        <div className="live">
          <section className="live-panel" aria-label={tt('aria.live-mode')}>
            <div className="live-top">
              <div>
                <span className="eyebrow">
                  {playing ? tt('live.status-playing') : tt('live.status-ready')}
                </span>
                <div className="live-section-name">
                  {displaySpan?.section.name || tt('live.no-section')}
                </div>
                <div className="live-position" aria-live="off">
                  {livePos
                    ? tt('live.bar-beat', livePos.bar, livePos.beat)
                    : tt('live.start-from-section', selectedSectionIndex + 1)}
                </div>
                {livePos && livePos.countInLeft > 0 ? (
                  <div className="count-in">
                    {tt('live.count-in', livePos.countInLeft.toFixed(1))}
                  </div>
                ) : null}
              </div>
              <div className="live-clock">
                <span>
                  {livePos ? formatTime(livePos.time) : '0:00'} / {formatTime(totalDuration)}
                </span>
                <span className="hint">{tt('live.output-hint')}</span>
              </div>
            </div>

            <div className="live-chips" aria-label={tt('aria.choose-section')}>
              {sections.map((section, index) => (
                <button
                  key={section.id}
                  type="button"
                  className={index === displaySectionIndex ? 'live-chip active' : 'live-chip'}
                  onClick={() => goToSection(index)}
                >
                  <span>{index + 1}</span>
                  {section.name || tt('inspector.section-number', index + 1)}
                </button>
              ))}
            </div>

            <div className="live-controls">
              <button
                type="button"
                className="btn subtle live-nav"
                onClick={() => goToSection(selectedSectionIndex - 1)}
                disabled={selectedSectionIndex <= 0}
              >
                {tt('live.previous')}
              </button>
              {playing ? (
                <button type="button" className="btn primary live-main" onClick={stopPlayback}>
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    aria-hidden="true"
                    fill="currentColor"
                  >
                    <rect x="7" y="7" width="10" height="10" rx="2" />
                  </svg>
                  {tt('transport.stop')}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn primary live-main"
                  onClick={() => void startPlayback(selectedSectionIndex)}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    aria-hidden="true"
                    fill="currentColor"
                  >
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                  {tt('live.start')}
                </button>
              )}
              <button
                type="button"
                className="btn subtle live-nav"
                onClick={() => goToSection(selectedSectionIndex + 1)}
                disabled={selectedSectionIndex >= sections.length - 1}
              >
                {tt('live.next')}
              </button>
            </div>

            <div className="live-options">
              <label className="check">
                <input
                  type="checkbox"
                  checked={countIn}
                  onChange={(event) => setCountIn(event.target.checked)}
                />
                <span>{tt('live.count-in-option')}</span>
              </label>
              {references.length > 0 ? (
                <span
                  className={`pill ${connectedReferences === references.length ? 'ok' : 'warn'}`}
                >
                  {connectedReferences === references.length
                    ? tt('live.reference-connected', connectedReferences)
                    : tt('live.reference-disconnected', connectedReferences, references.length)}
                </span>
              ) : (
                <span className="pill">{tt('live.no-reference')}</span>
              )}
            </div>

            {connectedReferences < references.length ? (
              <div className="live-warning">
                <span>{tt('live.reference-warning', references.length - connectedReferences)}</span>
                <button
                  type="button"
                  className="btn subtle small"
                  onClick={() => setMode('editor')}
                >
                  {tt('inspector.go-editor')}
                </button>
              </div>
            ) : null}

            {missingCues.length > 0 ? (
              <div className="live-warning error">
                <span>{tt('live.missing-cues', missingCues.length)}</span>
                <button
                  type="button"
                  className="btn subtle small"
                  onClick={() => setMode('editor')}
                >
                  {tt('inspector.go-editor')}
                </button>
              </div>
            ) : null}

            <div className="next-cue">
              <span className="eyebrow">{tt('inspector.next-cue')}</span>
              {nextCue ? (
                <p>
                  <strong>{nextCue.cue.text || tt('live.cue-empty')}</strong>
                  <span className="hint">
                    {' '}
                    ·{' '}
                    {tt(
                      'live.cue-position',
                      sectionName(nextCue.cue.sectionId),
                      nextCue.cue.bar,
                      nextCue.cue.beat,
                    )}
                    {nextCue.cue.audioKey && audioMap[nextCue.cue.audioKey]
                      ? ''
                      : tt('inspector.next-cue-not-rendered')}
                  </span>
                </p>
              ) : (
                <p className="hint">{tt('inspector.next-cue-empty')}</p>
              )}
            </div>

            <div className="live-shortcuts">
              <span>
                <kbd>Space</kbd> {tt('inspector.shortcuts-space')}
              </span>
              <span>
                <kbd>←</kbd> <kbd>→</kbd> {tt('inspector.shortcuts-arrows')}
              </span>
              <span>
                <kbd>Esc</kbd> {tt('inspector.shortcuts-esc')}
              </span>
            </div>
          </section>

          <aside className="panel live-notes" aria-label={tt('aria.stage-notes')}>
            <h2>{tt('inspector.stage-notes-title')}</h2>
            <ul>
              <li>{tt('inspector.stage-notes-1')}</li>
              <li>{tt('inspector.stage-notes-2')}</li>
              <li>{tt('inspector.stage-notes-3')}</li>
            </ul>
          </aside>
        </div>
      )}
    </main>
  );
}
