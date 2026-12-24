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
import LevelMeter from '@/components/LevelMeter';
import Waveform from '@/components/Waveform';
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
  sha256Hex,
} from '@/lib/mcue';
import { decodeBase64Duration, decodeReferencePeaks } from '@/lib/reference';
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
import {
  createDefaultProject,
  defaultCue,
  MAX_CUE_CHARS,
  newId,
  type Cue,
  type CueAudio,
  type Project,
  type ReferenceInfo,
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
const REF_LANE_HEIGHT = 52;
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
  | { kind: 'reference' }
  | null;
const UNMUTED: TrackMuted = { click: false, cue: false, reference: false };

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

function TrackIcon({ track }: { track: TrackName }) {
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
      {muted ? <path d="M17 9l4 6M21 9l-4 6" /> : <path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11" />}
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
  | 'check'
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
      ) : name === 'link' ? (
        <>
          <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.4 1.4" />
          <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.4-1.4" />
        </>
      ) : name === 'check' ? (
        <path d="M5 12.5l4.5 4.5L19 7" />
      ) : (
        <path d="M6 9l6 6 6-6" />
      )}
    </svg>
  );
}

export default function StudioClient() {
  const [project, setProject] = useState<Project | null>(null);
  const [audioMap, setAudioMap] = useState<Record<string, CueAudio>>({});
  const [refFile, setRefFile] = useState<File | null>(null);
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
  const [waveform, setWaveform] = useState<{
    key: string;
    duration: number;
    peaks: number[];
  } | null>(null);
  const [waveformBusy, setWaveformBusy] = useState(false);

  const engineRef = useRef<PlaybackEngine | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const mcueInputRef = useRef<HTMLInputElement | null>(null);
  const arrangeScrollRef = useRef<HTMLDivElement | null>(null);
  const pendingDurationsRef = useRef<Set<string>>(new Set());
  const cueDragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startTime: number;
  } | null>(null);
  const refDragRef = useRef<{ pointerId: number; startX: number; startOffset: number } | null>(
    null,
  );
  const mix: TrackMix = {
    clickGain: safeGain(project?.song.clickGain, 1),
    cueGain: safeGain(project?.song.cueGain, 1),
    referenceGain: safeGain(project?.song.referenceGain, 0.7),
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
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: Project | null = null;
      try {
        const saved = await idbGet<Project>('kv', SAVE_KEY);
        if (saved && saved.format === 1 && saved.song) {
          const offset = saved.song.referenceOffset;
          next = {
            ...saved,
            song: {
              ...saved.song,
              clickGain: safeGain(saved.song.clickGain, 1),
              cueGain: safeGain(saved.song.cueGain, 1),
              referenceGain: safeGain(saved.song.referenceGain, 0.7),
              referenceOffset:
                typeof offset === 'number' && Number.isFinite(offset)
                  ? Math.min(MAX_REFERENCE_OFFSET, Math.max(-MAX_REFERENCE_OFFSET, offset))
                  : 0,
            },
          };
        }
      } catch {
        // IndexedDB unavailable: start fresh
      }
      if (!next) next = createDefaultProject();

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

      if (cleaned.song.reference) {
        const file = await resolveStoredHandle(cleaned.song.reference, false);
        if (file && !cancelled) setRefFile(file);
      }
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

  const referenceSha = project?.song.reference?.sha256 ?? null;

  // Waveform peaks live in memory only; the audio file stays local.
  useEffect(() => {
    let cancelled = false;
    if (!refFile || !referenceSha) {
      setWaveform(null);
      setWaveformBusy(false);
      return;
    }
    setWaveformBusy(true);
    decodeReferencePeaks(refFile)
      .then((result) => {
        if (!cancelled) setWaveform({ key: referenceSha, ...result });
      })
      .catch(() => {
        if (!cancelled) setWaveform(null);
      })
      .finally(() => {
        if (!cancelled) setWaveformBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refFile, referenceSha]);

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
          setCueDurations((prev) => (prev[key] === undefined ? { ...prev, [key]: duration } : prev));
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
      referenceGain: safeGain(project?.song.referenceGain, 0.7),
      muted,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.song.clickGain, project?.song.cueGain, project?.song.referenceGain, muted]);

  function setTrackGain(track: TrackName, value: number) {
    if (!Number.isFinite(value)) return;
    const clamped = Math.round(Math.min(MAX_GAIN, Math.max(0, value)) * 100) / 100;
    const key = track === 'click' ? 'clickGain' : track === 'cue' ? 'cueGain' : 'referenceGain';
    updateSong((song) => ({ ...song, [key]: clamped }));
  }

  function toggleMute(track: TrackName) {
    setMuted((prev) => ({ ...prev, [track]: !prev[track] }));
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
          name: `Bagian ${song.sections.length + 1}`,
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

  function removeSection(id: string) {
    const section = project?.song.sections.find((item) => item.id === id);
    if (!section) return;
    const cueCount = project?.song.cues.filter((cue) => cue.sectionId === id).length ?? 0;
    if (
      cueCount > 0 &&
      !window.confirm(`Hapus bagian "${section.name}" beserta ${cueCount} cue di dalamnya?`)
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
    setLiveSection((index) => Math.max(0, Math.min(index, (project?.song.sections.length ?? 2) - 2)));
  }

  function addCueAtPlayhead() {
    if (!project || !timeline) return;
    const pos = cuePositionAt(timeline, playhead);
    if (!pos) {
      notify('Tambahkan minimal satu bagian lagu dulu.', 'err');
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
      notify('Audio cue gagal diputar di browser ini.', 'err');
    };
    audio.play().catch(() => {
      setPreviewingId(null);
      notify('Pemutaran diblokir browser. Coba tekan Putar sekali lagi.', 'err');
    });
  }

  async function renderOne(
    cue: Cue,
    baseProject: Project,
    baseAudio: Record<string, CueAudio>,
  ): Promise<{ project: Project; audio: Record<string, CueAudio>; fromServer: boolean }> {
    const text = cue.text.trim();
    if (!text) throw new Error('Teks cue masih kosong.');
    if (text.length > MAX_CUE_CHARS) {
      throw new Error(`Teks cue melebihi ${MAX_CUE_CHARS} karakter.`);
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
      notify(result.fromServer ? 'Cue selesai dibuat.' : 'Cue siap (diambil dari cache).');
    } catch (err) {
      notify((err as Error).message || 'Gagal membuat cue.', 'err');
    } finally {
      setRendering(null);
    }
  }

  async function renderAllCues() {
    if (!project || rendering) return;
    const targets = project.song.cues.filter((cue) => cue.text.trim() && !hasAudio(cue));
    if (targets.length === 0) {
      notify('Semua cue sudah punya audio.');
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
        lastError = (err as Error).message || 'Gagal membuat cue.';
        if (/kuota|terlalu banyak|belum dikonfigurasi|tidak bisa menghubungi/i.test(lastError)) break;
      }
    }
    setRendering(null);
    if (failed === 0) notify(`${ok} cue selesai dibuat.`);
    else notify(`${ok} cue berhasil, ${failed} gagal. ${lastError}`, 'err');
  }

  async function chooseNewReference() {
    if (refBusy) return;
    setRefBusy(true);
    try {
      const picked = await pickAudioFile();
      if (!picked) return;
      const sha256 = await sha256Hex(await picked.file.arrayBuffer());
      const reference: ReferenceInfo = {
        name: picked.file.name,
        size: picked.file.size,
        sha256,
      };
      if (playing) stopPlayback();
      setRefFile(picked.file);
      updateSong((song) => ({ ...song, reference, referenceOffset: 0 }));
      setSelection({ kind: 'reference' });
      if (picked.handle) await idbSet('handles', sha256, picked.handle).catch(() => undefined);
      notify('Audio referensi terhubung.');
    } catch (err) {
      notify((err as Error).message || 'Gagal memilih audio referensi.', 'err');
    } finally {
      setRefBusy(false);
    }
  }

  async function linkReference() {
    const reference = project?.song.reference;
    if (!reference || refBusy) return;
    setRefBusy(true);
    try {
      const fromHandle = await resolveStoredHandle(reference, true);
      if (fromHandle) {
        setRefFile(fromHandle);
        setSelection({ kind: 'reference' });
        notify('Audio referensi terhubung.');
        return;
      }
      const picked = await pickAudioFile();
      if (!picked) return;
      if (!(await fileMatchesReference(picked.file, reference))) {
        notify(
          `File tidak cocok dengan audio referensi "${reference.name}". Pilih file yang sama persis.`,
          'err',
        );
        return;
      }
      setRefFile(picked.file);
      setSelection({ kind: 'reference' });
      if (picked.handle) {
        await idbSet('handles', reference.sha256, picked.handle).catch(() => undefined);
      }
      notify('Audio referensi terhubung.');
    } catch (err) {
      notify((err as Error).message || 'Gagal menghubungkan audio referensi.', 'err');
    } finally {
      setRefBusy(false);
    }
  }

  function removeReference() {
    if (!window.confirm('Hapus audio referensi dari project ini?')) return;
    if (playing) stopPlayback();
    setRefFile(null);
    updateSong((song) => ({ ...song, reference: null, referenceOffset: 0 }));
  }

  function setReferenceOffset(value: number) {
    if (!project || !Number.isFinite(value)) return;
    const clamped =
      Math.round(
        Math.min(MAX_REFERENCE_OFFSET, Math.max(-MAX_REFERENCE_OFFSET, value)) * 1000,
      ) / 1000;
    if (playing) stopPlayback();
    updateSong((song) => ({ ...song, referenceOffset: clamped || 0 }));
  }

  function stopPlayback() {
    engineRef.current?.stop();
    setPlaying(false);
    setLivePos(null);
  }

  async function startEditorPlayback() {
    if (!project || !timeline) return;
    if (project.song.sections.length === 0) {
      notify('Tambahkan minimal satu bagian lagu.', 'err');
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
        referenceFile: refFile,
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
      notify((err as Error).message || 'Gagal memulai pemutaran.', 'err');
    }
  }

  function newProject() {
    if (
      !window.confirm(
        'Mulai project baru? Project yang sedang terbuka akan diganti (simpan .mcue dulu kalau perlu).',
      )
    ) {
      return;
    }
    stopPlayback();
    stopPreview();
    setProject(createDefaultProject());
    setAudioMap({});
    setRefFile(null);
    setLiveSection(0);
    setSelection(null);
    setMuted(UNMUTED);
    setPlayhead(0);
    setMode('editor');
    notify('Project baru dibuat.');
  }

  function saveMcue() {
    if (!project) return;
    const bytes = buildMcue(project, audioMap);
    downloadBytes(bytes, `${slugify(project.song.title)}${MCUE_EXTENSION}`, 'application/zip');
    notify('File .mcue diunduh. Audio referensi tetap di perangkat ini.');
  }

  async function openMcueFile(file: File) {
    try {
      const bundle = parseMcue(new Uint8Array(await file.arrayBuffer()));
      stopPlayback();
      stopPreview();
      setProject(bundle.project);
      setAudioMap(bundle.audio);
      setRefFile(null);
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
      if (bundle.project.song.reference) {
        const resolved = await resolveStoredHandle(bundle.project.song.reference, false);
        if (resolved) setRefFile(resolved);
      }
      notify('Project berhasil dibuka.');
    } catch (err) {
      notify((err as Error).message || 'Gagal membuka file .mcue.', 'err');
    }
  }

  async function startPlayback(index: number) {
    if (!project) return;
    if (project.song.sections.length === 0) {
      notify('Tambahkan minimal satu bagian lagu.', 'err');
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
        referenceFile: refFile,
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
      notify((err as Error).message || 'Gagal memulai pemutaran.', 'err');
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

  useEffect(() => {
    if (previewAudioRef.current) stopPreview();
    engineRef.current?.stop();
    setPlaying(false);
    setLivePos(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        // Biarkan tombol/link yang sedang fokus memakai aktivasi Spasi native.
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
  }, [mode, playing, liveSection, project, audioMap, refFile, countIn]);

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

  function handleRefPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!project?.song.reference) return;
    if (playing) stopPlayback();
    setSelection({ kind: 'reference' });
    event.currentTarget.setPointerCapture(event.pointerId);
    refDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startOffset: project.song.referenceOffset ?? 0,
    };
  }

  function handleRefPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = refDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    let next = drag.startOffset + (event.clientX - drag.startX) / pxPerSecond;
    if (snapReference && timeline) next = snapToBeat(timeline, next);
    setReferenceOffset(next);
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
    const fromTime = livePos ? livePos.time + 0.02 : (timeline.spans[selectedSectionIndex]?.start ?? 0);
    return timeline.cues.find((entry) => entry.time >= fromTime) ?? null;
  }, [timeline, livePos, selectedSectionIndex]);
  const missingCues = (project?.song.cues ?? []).filter((cue) => cue.text.trim() && !hasAudio(cue));
  const sectionName = (sectionId: string) =>
    project?.song.sections.find((section) => section.id === sectionId)?.name ?? 'Bagian';

  if (!ready || !project) {
    return (
      <main className="studio-loading">
        <p>Memuat studio…</p>
      </main>
    );
  }

  const ref = project.song.reference;
  const refConnected = Boolean(ref && refFile);
  const referenceOffset = project.song.referenceOffset ?? 0;
  const referenceGain = safeGain(project.song.referenceGain, 0.7);
  const waveformForRef = waveform && waveform.key === ref?.sha256 ? waveform : null;
  const referenceEnd = Math.max(0, referenceOffset + (waveformForRef?.duration ?? 0));

  const cueItems: Array<{
    time: number;
    cue: Cue;
    left: number;
    width: number;
    row: number;
  }> = [];
  const cueRowEnds: number[] = [];
  for (const entry of timeline?.cues ?? []) {
    const text = entry.cue.text.trim() || '(cue kosong)';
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

  return (
    <main className="studio">
      <header className="studio-header">
        <div className="studio-brand">
          <Link href="/" className="brand" aria-label="ClickCue — kembali ke beranda">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 15l7-10 7 10" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="12" cy="18" r="2.2" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <span>ClickCue</span>
          </Link>
          <div className="studio-tabs" role="tablist" aria-label="Mode studio">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'editor'}
              className={mode === 'editor' ? 'active' : ''}
              onClick={() => setMode('editor')}
            >
              Editor
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'live'}
              className={mode === 'live' ? 'active' : ''}
              onClick={() => setMode('live')}
            >
              Mode Live
            </button>
          </div>
        </div>
        <div className="studio-top-actions">
          <button type="button" className="btn subtle" onClick={newProject}>
            Baru
          </button>
          <button
            type="button"
            className="btn subtle"
            onClick={() => mcueInputRef.current?.click()}
            disabled={rendering !== null}
          >
            Buka
          </button>
          <button type="button" className="btn primary" onClick={saveMcue} disabled={rendering !== null}>
            Simpan .mcue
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
      </header>

      {notice ? (
        <div className={`notice ${notice.kind}`} role="status" aria-live="polite">
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Tutup notifikasi">
            ×
          </button>
        </div>
      ) : null}

      {mode === 'editor' ? (
        <div className="editor">
          <div className="project-bar">
            <label className="field project-title">
              <span>Judul lagu</span>
              <input
                value={project.song.title}
                onChange={(event) =>
                  updateSong((song) => ({ ...song, title: event.target.value }))
                }
                placeholder="Nama lagu"
                maxLength={120}
              />
            </label>
            <div className="song-meta">
              <span>
                {sections.length} bagian · {formatTime(totalDuration)} · {project.song.cues.length}{' '}
                cue
              </span>
              <span>
                Output: click + cue stereo ke audio interface. Rekomendasi: Chrome/Edge desktop atau
                iPad, bukan Bluetooth.
              </span>
            </div>
          </div>

          <div className="editor-workspace">
          <section className="panel arrange-panel" aria-label="Arrangement lagu">
            <div className="transport">
              <button
                type="button"
                className="btn primary"
                onClick={() => void startEditorPlayback()}
                disabled={sections.length === 0 || rendering !== null}
              >
                {playing ? (
                  <>
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
                      <rect x="7" y="7" width="10" height="10" rx="2" />
                    </svg>
                    Stop
                  </>
                ) : (
                  <>
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
                      <path d="M8 5.5v13l11-6.5z" />
                    </svg>
                    Putar
                  </>
                )}
              </button>
              <span className="transport-time" aria-live="off">
                {formatTime(playhead)} / {formatTime(totalDuration)}
              </span>
              <span className="pill">{project.song.cues.length} cue</span>
              <div className="transport-tools">
                <button type="button" className="btn subtle small" onClick={addSection}>
                  + Bagian
                </button>
                <button type="button" className="btn subtle small" onClick={addCueAtPlayhead}>
                  + Cue di playhead
                </button>
                <button
                  type="button"
                  className="btn subtle small"
                  onClick={() => void renderAllCues()}
                  disabled={rendering !== null || project.song.cues.length === 0}
                >
                  {rendering ? `Merender ${rendering.done}/${rendering.total}…` : 'Render semua cue'}
                </button>
                <label className="zoom-control">
                  <span>Zoom</span>
                  <input
                    type="range"
                    min={MIN_PX_PER_SECOND}
                    max={MAX_PX_PER_SECOND}
                    step={4}
                    value={pxPerSecond}
                    onChange={(event) => setPxPerSecond(Number(event.target.value))}
                    aria-label="Zoom timeline"
                  />
                </label>
              </div>
            </div>

            <div className="arrange-grid">
              <div className="track-heads">
                <div className="track-head ruler-head" style={{ height: RULER_HEIGHT }}>
                  <span className="track-label">Bar</span>
                </div>
                {(
                  [
                    { name: 'click', label: 'Click', title: 'Click (metronom)', height: CLICK_LANE_HEIGHT },
                    { name: 'cue', label: 'Cue', title: 'Cue TTS', height: cueLaneHeight },
                    { name: 'reference', label: 'Ref', title: 'Audio referensi', height: REF_LANE_HEIGHT },
                  ] as const
                ).map((track) => {
                  const gain =
                    track.name === 'click'
                      ? safeGain(project.song.clickGain, 1)
                      : track.name === 'cue'
                        ? safeGain(project.song.cueGain, 1)
                        : safeGain(project.song.referenceGain, 0.7);
                  const isMuted = Boolean(muted[track.name]);
                  return (
                    <div
                      key={track.name}
                      className={`track-head track-head-mix ${isMuted ? 'is-muted' : ''}`}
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
                        aria-label={`${isMuted ? 'Unmute' : 'Mute'} ${track.title}`}
                        title={`${isMuted ? 'Unmute' : 'Mute'} ${track.title}`}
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
                        onChange={(event) =>
                          setTrackGain(track.name, Number(event.target.value))
                        }
                        aria-label={`Volume ${track.title} (${Math.round(gain * 100)}%)`}
                        title={`Volume ${track.title}: ${Math.round(gain * 100)}%`}
                      />
                      <LevelMeter engineRef={engineRef} source={track.name} active={playing} />
                    </div>
                  );
                })}
              </div>

              <div className="arrange-scroll" ref={arrangeScrollRef}>
                <div className="arrange-content" style={{ width: contentWidth }}>
                  <div
                    className="arrange-ruler"
                    style={{ height: RULER_HEIGHT }}
                    onClick={handleRulerClick}
                    title="Klik untuk memindahkan playhead dan memilih bagian"
                  >
                    {timeline?.spans.map((span, index) => {
                      const left = span.start * pxPerSecond;
                      const width = Math.max(1, span.duration * pxPerSecond);
                      const barWidth = span.section.beatsPerBar * span.beatDuration * pxPerSecond;
                      const step = barWidth >= 24 ? 1 : Math.max(1, Math.ceil(24 / Math.max(barWidth, 1)));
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
                            {index + 1}. {span.section.name || 'Bagian'}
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
                    style={{ height: CLICK_LANE_HEIGHT }}
                    aria-label="Pola click"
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
                    aria-label="Cue"
                    onClick={(event) => {
                      if (event.target === event.currentTarget) setSelection(null);
                    }}
                  >
                    {cueItems.length === 0 ? (
                      <span className="lane-empty">
                        Belum ada cue. Klik &ldquo;+ Cue di playhead&rdquo; lalu isi teksnya di inspector.
                      </span>
                    ) : null}
                    {cueItems.map((item) => {
                      const cue = item.cue;
                      const section = sections.find((entry) => entry.id === cue.sectionId);
                      const ready = hasAudio(cue);
                      const positionLabel = `${section?.name || 'Bagian'} · bar ${cue.bar} ketuk ${cue.beat}`;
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
                          title={`${cue.text.trim() || '(cue kosong)'} — ${positionLabel}`}
                          aria-label={`Cue ${cue.text.trim() || 'kosong'} di ${positionLabel}`}
                          onFocus={() => setSelection({ kind: 'cue', id: cue.id })}
                          onPointerDown={(event) => handleCuePointerDown(event, cue, item.time)}
                          onPointerMove={handleCuePointerMove}
                          onPointerUp={handleCuePointerEnd}
                          onPointerCancel={handleCuePointerEnd}
                        >
                          <span className="cue-block-text">{cue.text.trim() || '(cue kosong)'}</span>
                          <span className="cue-block-meta">
                            {cue.bar}.{cue.beat}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="arrange-lane ref-lane"
                    style={{ height: REF_LANE_HEIGHT }}
                    aria-label="Audio referensi"
                    onClick={() => {
                      if (ref) setSelection({ kind: 'reference' });
                    }}
                  >
                    {ref && refConnected ? (
                      <button
                        type="button"
                        className={`ref-block ${
                          selection?.kind === 'reference' ? 'active' : ''
                        }`}
                        style={{
                          left: referenceOffset * pxPerSecond,
                          width: waveformForRef
                            ? Math.max(24, waveformForRef.duration * pxPerSecond)
                            : 220,
                        }}
                        title="Klik untuk pengaturan referensi; geser untuk mengubah offset"
                        aria-label={`Audio referensi ${ref.name}; klik untuk pengaturan, geser untuk offset`}
                        onFocus={() => setSelection({ kind: 'reference' })}
                        onPointerDown={handleRefPointerDown}
                        onPointerMove={handleRefPointerMove}
                        onPointerUp={handleRefPointerEnd}
                        onPointerCancel={handleRefPointerEnd}
                      >
                        {waveformForRef ? (
                          <Waveform peaks={waveformForRef.peaks} />
                        ) : (
                          <span className="ref-placeholder">
                            {waveformBusy ? 'Membaca waveform…' : 'Waveform tidak tersedia'}
                          </span>
                        )}
                        <span className="ref-block-label">{ref.name}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={`lane-empty-btn ${
                          selection?.kind === 'reference' ? 'active' : ''
                        }`}
                        onClick={() => setSelection({ kind: 'reference' })}
                      >
                        {ref
                          ? 'Audio referensi belum terhubung di sesi ini — hubungkan lewat inspector.'
                          : 'Belum ada audio referensi. Pilih file lokal lewat inspector.'}
                      </button>
                    )}
                  </div>

                  <div
                    className="playhead"
                    style={{ left: playheadLeft }}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="master-meter" aria-label="Level master (RMS)">
                <div className="master-head" style={{ height: RULER_HEIGHT }}>
                  dB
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

            <p className="hint arrange-help">
              Klik ruler untuk memindahkan playhead dan memilih bagian. Tombol Putar mulai dari
              playhead. Klik waveform referensi untuk pengaturan, geser blok/waveform langsung di
              timeline.
            </p>
          </section>

          <section className="panel inspector" aria-label="Inspector project">
            <div className="inspector-card">
              {selectedCue ? (
                  <>
                    <div className="inspector-title">
                      <div>
                        <span className="eyebrow">Cue</span>
                        <h2>
                          {selectedCueSection?.name || 'Bagian'} · bar {selectedCue.bar} ketuk{' '}
                          {selectedCue.beat}
                        </h2>
                      </div>
                      <span className={`pill ${hasAudio(selectedCue) ? 'ok' : 'warn'}`}>
                        {hasAudio(selectedCue) ? 'Audio siap' : 'Belum di-render'}
                      </span>
                    </div>

                    <div className="inspector-fields">
                      <label className="field">
                        <span>Bagian</span>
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
                              {item.name || 'Tanpa nama'}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>Bar</span>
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
                        <span>Ketuk</span>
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
                        Teks cue (TTS) · {selectedCue.text.length}/{MAX_CUE_CHARS}
                      </span>
                      <textarea
                        rows={3}
                        value={selectedCue.text}
                        maxLength={MAX_CUE_CHARS}
                        placeholder='Contoh: "Reff, 1 2 3 4" atau "Gitar solo, 4 bar"'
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
                        Generate
                      </button>
                      <button
                        type="button"
                        className="btn subtle small"
                        onClick={() => previewCue(selectedCue)}
                        disabled={!hasAudio(selectedCue)}
                      >
                        {previewingId === selectedCue.id ? 'Memutar…' : 'Putar cue'}
                      </button>
                      <button
                        type="button"
                        className="btn subtle small danger"
                        onClick={() => removeCue(selectedCue.id)}
                      >
                        Hapus cue
                      </button>
                    </div>

                    <details className="cue-adv">
                      <summary>Suara, kecepatan, dan level</summary>
                      <div className="cue-adv-grid">
                        <label className="field">
                          <span>Bahasa</span>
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
                          <span>Voice (opsional)</span>
                          <input
                            value={selectedCue.voice}
                            placeholder="Default Google"
                            onChange={(event) =>
                              updateCue(selectedCue.id, { voice: event.target.value })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Kecepatan ({selectedCue.speakingRate.toFixed(2)}x)</span>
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
                          <span>Volume cue ({Math.round(selectedCue.gain * 100)}%)</span>
                          <input
                            type="range"
                            min={0}
                            max={1.5}
                            step={0.05}
                            value={selectedCue.gain}
                            onChange={(event) =>
                              updateCue(selectedCue.id, {
                                gain: numberOr(event.target.value, 1),
                              })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>
                            Pan (
                            {selectedCue.pan === 0
                              ? 'tengah'
                              : selectedCue.pan < 0
                                ? `kiri ${Math.round(Math.abs(selectedCue.pan) * 100)}%`
                                : `kanan ${Math.round(selectedCue.pan * 100)}%`}
                            )
                          </span>
                          <input
                            type="range"
                            min={-1}
                            max={1}
                            step={0.1}
                            value={selectedCue.pan}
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
                    <div className="inspector-title section-card-head">
                      <div>
                        <span className="eyebrow">
                          Bagian {selectedSectionIndexInSong + 1}
                        </span>
                        <div className="card-title-row">
                          <h2>{selectedSection.name || 'Tanpa nama'}</h2>
                          <span
                            className="duration-pill"
                            aria-label={`Durasi ${formatTime(selectedSectionDuration)}`}
                          >
                            <UiIcon name="stopwatch" size={13} />
                            {formatTime(selectedSectionDuration)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="soft-danger-btn"
                        onClick={() => removeSection(selectedSection.id)}
                      >
                        <UiIcon name="trash" size={14} />
                        Hapus bagian
                      </button>
                    </div>

                    <label className="field section-name-field">
                      <span>Nama bagian</span>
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
                        <label htmlFor="section-bpm">BPM</label>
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
                              aria-label="Kurangi BPM"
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
                              aria-label="Tambah BPM"
                            >
                              +
                            </button>
                          </div>
                          <span className="stepper-unit">BPM</span>
                        </div>
                      </div>

                      <div className="field">
                        <span>Birama</span>
                        <div className="birama-control">
                          <span className="select-wrap birama-select">
                            <select
                              value={selectedSection.beatsPerBar}
                              onChange={(event) =>
                                updateSection(selectedSection.id, {
                                  beatsPerBar: numberOr(event.target.value, 4),
                                })
                              }
                              aria-label="Pembilang birama"
                            >
                              {BAR_OPTIONS.map((option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              ))}
                            </select>
                            <UiIcon name="chevron" size={12} />
                          </span>
                          <span className="birama-slash" aria-hidden="true">
                            /
                          </span>
                          <span className="select-wrap birama-select">
                            <select
                              value={selectedSection.beatUnit}
                              onChange={(event) =>
                                updateSection(selectedSection.id, {
                                  beatUnit: numberOr(event.target.value, 4),
                                })
                              }
                              aria-label="Penyebut birama"
                            >
                              <option value={4}>4</option>
                              <option value={8}>8</option>
                            </select>
                            <UiIcon name="chevron" size={12} />
                          </span>
                        </div>
                      </div>

                      <div className="field">
                        <label htmlFor="section-bars">Jumlah bar</label>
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
                              aria-label="Kurangi jumlah bar"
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
                              aria-label="Tambah jumlah bar"
                            >
                              +
                            </button>
                          </div>
                          <span className="stepper-unit">bar</span>
                        </div>
                      </div>

                      <div className="field">
                        <label htmlFor="section-subdivision">Subdivisi click</label>
                        <span className="select-wrap select-control">
                          <select
                            id="section-subdivision"
                            value={selectedSection.subdivision}
                            onChange={(event) =>
                              updateSection(selectedSection.id, {
                                subdivision: numberOr(event.target.value, 1) === 2 ? 2 : 1,
                              })
                            }
                          >
                            <option value={1}>Tiap ketukan</option>
                            <option value={2}>2x (subdivisi)</option>
                          </select>
                          <UiIcon name="chevron" size={14} />
                        </span>
                      </div>
                    </div>

                    <div className="inspector-note plain">
                      <UiIcon name="info" size={15} />
                      <p>
                        Durasi bagian ini {formatTime(selectedSectionDuration)}. Menghapus bagian
                        juga akan menghapus cue di dalamnya.
                      </p>
                    </div>
                  </>
                ) : showReferenceCard ? (
                  <>
                    <div className="inspector-title ref-card-head">
                      <div>
                        <span className="eyebrow">Audio</span>
                        <h2>Referensi lokal</h2>
                      </div>
                      {ref ? (
                        <span className={`status-pill ${refConnected ? 'ok' : 'warn'}`}>
                          <span className="status-dot" aria-hidden="true" />
                          {refConnected ? 'Terhubung' : 'Belum terhubung'}
                        </span>
                      ) : null}
                    </div>

                    {ref ? (
                      <div className="ref-file-card">
                        <div className="ref-file-main">
                          <span className="ref-file-icon" aria-hidden="true">
                            <UiIcon name="waveform" size={18} />
                          </span>
                          <div className="ref-file-text">
                            <p className="ref-file-name">{ref.name}</p>
                            <p className="ref-file-meta">
                              Sidik: {ref.sha256.slice(0, 12)}… · file tidak ikut tersimpan di
                              .mcue
                            </p>
                          </div>
                        </div>
                        <div className="ref-file-actions">
                          {!refConnected ? (
                            <button
                              type="button"
                              className="btn primary small ref-connect-btn"
                              onClick={linkReference}
                              disabled={refBusy}
                            >
                              <UiIcon name="link" size={14} />
                              {refBusy ? 'Memeriksa…' : 'Hubungkan file'}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn subtle small"
                            onClick={chooseNewReference}
                            disabled={refBusy}
                          >
                            <UiIcon name="swap" size={14} />
                            Ganti file
                          </button>
                          <button
                            type="button"
                            className="btn danger-soft small"
                            onClick={removeReference}
                          >
                            <UiIcon name="trash" size={14} />
                            Hapus
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="ref-file-card ref-file-empty">
                        <div className="ref-file-main">
                          <span className="ref-file-icon" aria-hidden="true">
                            <UiIcon name="waveform" size={18} />
                          </span>
                          <p className="ref-file-meta">
                            Belum ada backing track. File tetap di perangkat ini dan tidak di-upload.
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn primary small"
                          onClick={chooseNewReference}
                          disabled={refBusy}
                        >
                          {refBusy ? 'Membaca file…' : 'Pilih audio referensi'}
                        </button>
                      </div>
                    )}

                    {ref ? (
                      <>
                        <div className="ref-control-group">
                          <span className="group-label">Offset referensi (detik)</span>
                          <div className="offset-row">
                            <button
                              type="button"
                              className="btn subtle small"
                              onClick={() => setReferenceOffset(referenceOffset - 0.01)}
                              aria-label="Geser referensi 10 milidetik lebih awal"
                            >
                              −10 ms
                            </button>
                            <span className="offset-input-wrap">
                              <input
                                key={referenceOffset}
                                type="number"
                                min={-MAX_REFERENCE_OFFSET}
                                max={MAX_REFERENCE_OFFSET}
                                step={0.01}
                                defaultValue={Number(referenceOffset.toFixed(3))}
                                aria-label="Offset referensi (detik)"
                                onBlur={(event) =>
                                  setReferenceOffset(numberOr(event.target.value, referenceOffset))
                                }
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') event.currentTarget.blur();
                                }}
                              />
                              <span className="offset-unit" aria-hidden="true">
                                s
                              </span>
                            </span>
                            <button
                              type="button"
                              className="btn subtle small"
                              onClick={() => setReferenceOffset(referenceOffset + 0.01)}
                              aria-label="Geser referensi 10 milidetik lebih lambat"
                            >
                              +10 ms
                            </button>
                            <button
                              type="button"
                              className="btn subtle small"
                              onClick={() => setReferenceOffset(0)}
                            >
                              Reset
                            </button>
                          </div>
                        </div>

                        <label className="check snap-check">
                          <input
                            type="checkbox"
                            checked={snapReference}
                            onChange={(event) => setSnapReference(event.target.checked)}
                          />
                          <span className="checkbox-box" aria-hidden="true">
                            <UiIcon name="check" size={14} />
                          </span>
                          <span>Snap ke grid ketuk saat waveform digeser</span>
                        </label>
                      </>
                    ) : null}

                    <div className="ref-volume">
                      <span className="group-label">
                        Volume referensi ({Math.round(referenceGain * 100)}%)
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
                          value={referenceGain}
                          onChange={(event) =>
                            setTrackGain('reference', Number(event.target.value))
                          }
                          aria-label="Volume audio referensi"
                          style={
                            {
                              '--fill': `${Math.min(100, (referenceGain / MAX_GAIN) * 100)}%`,
                            } as CSSProperties
                          }
                        />
                        <span className="volume-value">
                          {Math.round(referenceGain * 100)}%
                        </span>
                      </div>
                    </div>

                    {ref ? (
                      <div className="inspector-note">
                        <UiIcon name="info" size={15} />
                        <p>
                          Positif = referensi mulai lebih lambat. Geser waveform di lane Referensi,
                          atau gunakan tombol/input ini.
                        </p>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <>
                    <div className="inspector-title">
                      <div>
                        <span className="eyebrow">Inspector</span>
                        <h2>Pilih item di timeline</h2>
                      </div>
                    </div>
                    <p className="hint">
                      Klik ruler untuk memilih bagian dan memindah playhead. Klik blok cue untuk
                      mengedit teks, suara, dan levelnya. Klik waveform atau lane referensi untuk
                      mengatur file, offset, dan volumenya.
                    </p>
                  </>
                )}
            </div>
          </section>
          </div>
        </div>
      ) : (
        <div className="live">
          <section className="live-panel" aria-label="Mode live">
            <div className="live-top">
              <div>
                <span className="eyebrow">{playing ? 'Sedang berjalan' : 'Siap dimulai'}</span>
                <div className="live-section-name">
                  {displaySpan?.section.name || 'Belum ada bagian'}
                </div>
                <div className="live-position" aria-live="off">
                  {livePos
                    ? `Bar ${livePos.bar} · Ketuk ${livePos.beat}`
                    : `Mulai dari bagian ${selectedSectionIndex + 1}`}
                </div>
                {livePos && livePos.countInLeft > 0 ? (
                  <div className="count-in">Hitung masuk… mulai dalam {livePos.countInLeft.toFixed(1)} detik</div>
                ) : null}
              </div>
              <div className="live-clock">
                <span>
                  {livePos ? formatTime(livePos.time) : '0:00'} / {formatTime(totalDuration)}
                </span>
                <span className="hint">Kiri-kanan keluaran ke mixer/IEM</span>
              </div>
            </div>

            <div className="live-chips" aria-label="Pilih bagian">
              {sections.map((section, index) => (
                <button
                  key={section.id}
                  type="button"
                  className={index === displaySectionIndex ? 'live-chip active' : 'live-chip'}
                  onClick={() => goToSection(index)}
                >
                  <span>{index + 1}</span>
                  {section.name || `Bagian ${index + 1}`}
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
                Sebelumnya
              </button>
              {playing ? (
                <button type="button" className="btn primary live-main" onClick={stopPlayback}>
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
                    <rect x="7" y="7" width="10" height="10" rx="2" />
                  </svg>
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  className="btn primary live-main"
                  onClick={() => void startPlayback(selectedSectionIndex)}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                  Mulai
                </button>
              )}
              <button
                type="button"
                className="btn subtle live-nav"
                onClick={() => goToSection(selectedSectionIndex + 1)}
                disabled={selectedSectionIndex >= sections.length - 1}
              >
                Berikutnya
              </button>
            </div>

            <div className="live-options">
              <label className="check">
                <input
                  type="checkbox"
                  checked={countIn}
                  onChange={(event) => setCountIn(event.target.checked)}
                />
                <span>Hitung masuk 1 bar sebelum mulai</span>
              </label>
              {ref ? (
                <span className={`pill ${refConnected ? 'ok' : 'warn'}`}>
                  Audio referensi {refConnected ? 'terhubung' : 'belum terhubung'}
                </span>
              ) : (
                <span className="pill">Tanpa audio referensi</span>
              )}
            </div>

            {!refConnected && ref ? (
              <div className="live-warning">
                <span>
                  Audio referensi belum terhubung di sesi ini. Hubungkan lewat tab Editor agar ikut
                  berbunyi.
                </span>
                <button type="button" className="btn subtle small" onClick={() => setMode('editor')}>
                  Ke Editor
                </button>
              </div>
            ) : null}

            {missingCues.length > 0 ? (
              <div className="live-warning error">
                <span>
                  {missingCues.length} cue belum punya audio dan tidak akan berbunyi. Render dulu di
                  Editor.
                </span>
                <button type="button" className="btn subtle small" onClick={() => setMode('editor')}>
                  Ke Editor
                </button>
              </div>
            ) : null}

            <div className="next-cue">
              <span className="eyebrow">Cue berikutnya</span>
              {nextCue ? (
                <p>
                  <strong>{nextCue.cue.text || '(teks kosong)'}</strong>
                  <span className="hint">
                    {' '}
                    · {sectionName(nextCue.cue.sectionId)} bar {nextCue.cue.bar} ketuk {nextCue.cue.beat}
                    {nextCue.cue.audioKey && audioMap[nextCue.cue.audioKey] ? '' : ' · belum di-render'}
                  </span>
                </p>
              ) : (
                <p className="hint">Tidak ada cue setelah posisi ini.</p>
              )}
            </div>

            <div className="live-shortcuts">
              <span><kbd>Spasi</kbd> mulai / stop</span>
              <span><kbd>←</kbd> <kbd>→</kbd> pindah bagian</span>
              <span><kbd>Esc</kbd> stop</span>
            </div>
          </section>

          <aside className="panel live-notes" aria-label="Catatan panggung">
            <h2>Sebelum tampil</h2>
            <ul>
              <li>Gunakan kabel USB audio interface ke mixer/IEM, bukan Bluetooth.</li>
              <li>Layar tetap menyala dan jangan kunci perangkat; pasang app sebagai PWA.</li>
              <li>Semua cue dan audio referensi sudah tersedia offline setelah dibuka sekali.</li>
              <li>Tidak ada export WAV: file .mcue menyimpan sequence, bukan audio referensi.</li>
            </ul>
          </aside>
        </div>
      )}
    </main>
  );
}

