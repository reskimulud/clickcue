'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PlaybackEngine, type PlaybackPosition } from '@/lib/audio';
import {
  buildMcue,
  cleanProject,
  MCUE_EXTENSION,
  parseMcue,
  sha256Hex,
} from '@/lib/mcue';
import { idbGet, idbSet } from '@/lib/storage';
import { buildTimeline, formatTime } from '@/lib/timeline';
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
const LANGUAGE_OPTIONS = [
  { value: 'id-ID', label: 'Indonesia (id-ID)' },
  { value: 'en-US', label: 'English US (en-US)' },
  { value: 'en-GB', label: 'English UK (en-GB)' },
];

type Notice = { kind: 'ok' | 'err'; text: string } | null;
type RenderProgress = { done: number; total: number } | null;
type HandlePermission = 'granted' | 'prompt' | 'denied';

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

  const engineRef = useRef<PlaybackEngine | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const mcueInputRef = useRef<HTMLInputElement | null>(null);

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
        if (saved && saved.format === 1 && saved.song) next = saved;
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

  function updateSong(update: (song: Project['song']) => Project['song']) {
    setProject((prev) => (prev ? { ...prev, song: update(prev.song) } : prev));
  }

  function addSection() {
    updateSong((song) => ({
      ...song,
      sections: [
        ...song.sections,
        {
          id: newId(),
          name: `Bagian ${song.sections.length + 1}`,
          bpm: 120,
          beatsPerBar: 4,
          beatUnit: 4,
          bars: 4,
          subdivision: 1,
        },
      ],
    }));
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
    setLiveSection((index) => Math.max(0, Math.min(index, (project?.song.sections.length ?? 2) - 2)));
  }

  function addCue(sectionId: string) {
    updateSong((song) => ({
      ...song,
      cues: [...song.cues, defaultCue(sectionId)],
    }));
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
      setRefFile(picked.file);
      updateSong((song) => ({ ...song, reference }));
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
    setRefFile(null);
    updateSong((song) => ({ ...song, reference: null }));
  }

  function stopPlayback() {
    engineRef.current?.stop();
    setPlaying(false);
    setLivePos(null);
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
    if (mode === 'editor') {
      if (previewAudioRef.current) stopPreview();
      engineRef.current?.stop();
      setPlaying(false);
      setLivePos(null);
    }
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

  const timeline = useMemo(() => (project ? buildTimeline(project.song) : null), [project]);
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
          <section className="panel song-panel" aria-label="Identitas lagu dan audio referensi">
            <div className="song-row">
              <label className="field grow">
                <span>Judul lagu</span>
                <input
                  value={project.song.title}
                  onChange={(event) => updateSong((song) => ({ ...song, title: event.target.value }))}
                  placeholder="Nama lagu"
                  maxLength={120}
                />
              </label>
              <div className="song-meta">
                <span>
                  {sections.length} bagian · {formatTime(totalDuration)} · {project.song.cues.length} cue
                </span>
                <span>
                  Output: click + cue stereo ke audio interface. Rekomendasi: Chrome/Edge desktop atau
                  iPad, bukan Bluetooth.
                </span>
              </div>
            </div>

            <div className="reference-row">
              <div className="reference-info">
                <strong>Audio referensi (lokal)</strong>
                {ref ? (
                  <>
                    <span className="ref-name">{ref.name}</span>
                    <span className={`pill ${refConnected ? 'ok' : 'warn'}`}>
                      {refConnected ? 'Terhubung' : 'Belum terhubung di sesi ini'}
                    </span>
                    <span className="hint">
                      Sidik: {ref.sha256.slice(0, 12)}… · tidak ikut tersimpan di file .mcue
                    </span>
                  </>
                ) : (
                  <span className="hint">Belum ada backing track. File tetap di perangkat ini.</span>
                )}
              </div>
              <div className="reference-actions">
                {ref ? (
                  <>
                    {!refConnected ? (
                      <button type="button" className="btn primary" onClick={linkReference} disabled={refBusy}>
                        {refBusy ? 'Memeriksa…' : 'Hubungkan file'}
                      </button>
                    ) : null}
                    <button type="button" className="btn subtle" onClick={chooseNewReference} disabled={refBusy}>
                      Ganti file
                    </button>
                    <button type="button" className="btn subtle danger" onClick={removeReference}>
                      Hapus
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn primary" onClick={chooseNewReference} disabled={refBusy}>
                    {refBusy ? 'Membaca file…' : 'Pilih audio referensi'}
                  </button>
                )}
              </div>
              <label className="field compact">
                <span>Volume referensi ({Math.round(project.song.referenceGain * 100)}%)</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={project.song.referenceGain}
                  onChange={(event) =>
                    updateSong((song) => ({ ...song, referenceGain: numberOr(event.target.value, 0.7) }))
                  }
                />
              </label>
            </div>
          </section>

          <section className="panel" aria-label="Bagian lagu">
            <div className="panel-head">
              <div>
                <h2>Bagian lagu</h2>
                <p className="hint">Setiap bagian punya tempo dan birama sendiri. Click berbunyi aksen di ketuk pertama.</p>
              </div>
              <button type="button" className="btn subtle" onClick={addSection}>
                + Tambah bagian
              </button>
            </div>

            {sections.length === 0 ? (
              <p className="empty">Belum ada bagian. Tambahkan minimal satu bagian untuk memasang click dan cue.</p>
            ) : (
              <div className="section-list">
                {sections.map((section, index) => {
                  const span = timeline?.spans[index];
                  return (
                    <article className="section-card" key={section.id}>
                      <div className="section-card-head">
                        <div className="section-title">
                          <span className="index-badge">{index + 1}</span>
                          <input
                            aria-label={`Nama bagian ${index + 1}`}
                            value={section.name}
                            maxLength={40}
                            onChange={(event) => updateSection(section.id, { name: event.target.value })}
                          />
                          <span className="section-time">{formatTime(span?.duration ?? 0)}</span>
                        </div>
                        <button
                          type="button"
                          className="btn subtle danger small"
                          onClick={() => removeSection(section.id)}
                          aria-label={`Hapus bagian ${section.name}`}
                        >
                          Hapus bagian
                        </button>
                      </div>

                      <div className="section-grid">
                        <label className="field">
                          <span>BPM</span>
                          <input
                            type="number"
                            min={30}
                            max={320}
                            step={1}
                            value={section.bpm}
                            onChange={(event) =>
                              updateSection(section.id, {
                                bpm: Math.min(320, Math.max(30, numberOr(event.target.value, 120))),
                              })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Pembilang</span>
                          <select
                            value={section.beatsPerBar}
                            onChange={(event) =>
                              updateSection(section.id, { beatsPerBar: numberOr(event.target.value, 4) })
                            }
                          >
                            {BAR_OPTIONS.map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          <span>Penyebut</span>
                          <select
                            value={section.beatUnit}
                            onChange={(event) =>
                              updateSection(section.id, { beatUnit: numberOr(event.target.value, 4) })
                            }
                          >
                            <option value={4}>4</option>
                            <option value={8}>8</option>
                          </select>
                        </label>
                        <label className="field">
                          <span>Jumlah bar</span>
                          <input
                            type="number"
                            min={1}
                            max={999}
                            step={1}
                            value={section.bars}
                            onChange={(event) =>
                              updateSection(section.id, {
                                bars: Math.min(999, Math.max(1, Math.round(numberOr(event.target.value, 4)))),
                              })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Subdivisi click</span>
                          <select
                            value={section.subdivision}
                            onChange={(event) =>
                              updateSection(section.id, {
                                subdivision: numberOr(event.target.value, 1) === 2 ? 2 : 1,
                              })
                            }
                          >
                            <option value={1}>Tiap ketukan</option>
                            <option value={2}>2x (subdivisi)</option>
                          </select>
                        </label>
                      </div>

                      <div className="cue-block">
                        <div className="cue-block-head">
                          <h3>Cue di {section.name || `Bagian ${index + 1}`}</h3>
                          <button
                            type="button"
                            className="btn subtle small"
                            onClick={() => addCue(section.id)}
                          >
                            + Tambah cue
                          </button>
                        </div>
                        {project.song.cues.filter((cue) => cue.sectionId === section.id).length === 0 ? (
                          <p className="hint">Belum ada cue di bagian ini.</p>
                        ) : (
                          sectionCues(project, section).map((cue) => (
                            <div className="cue-card" key={cue.id}>
                              <div className="cue-main">
                                <label className="pos-input">
                                  <span>Bar</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={section.bars}
                                    value={cue.bar}
                                    onChange={(event) =>
                                      updateCue(cue.id, {
                                        bar: Math.min(
                                          section.bars,
                                          Math.max(1, Math.round(numberOr(event.target.value, 1))),
                                        ),
                                      })
                                    }
                                  />
                                </label>
                                <label className="pos-input">
                                  <span>Ketuk</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={section.beatsPerBar}
                                    value={cue.beat}
                                    onChange={(event) =>
                                      updateCue(cue.id, {
                                        beat: Math.min(
                                          section.beatsPerBar,
                                          Math.max(1, Math.round(numberOr(event.target.value, 1))),
                                        ),
                                      })
                                    }
                                  />
                                </label>
                                <label className="field grow cue-text-field">
                                  <span>Teks cue (TTS)</span>
                                  <textarea
                                    rows={2}
                                    value={cue.text}
                                    maxLength={MAX_CUE_CHARS}
                                    placeholder='Contoh: "Reff, 1 2 3 4" atau "Gitar solo, 4 bar"'
                                    onChange={(event) => updateCue(cue.id, { text: event.target.value })}
                                  />
                                </label>
                              </div>

                              <div className="cue-actions">
                                <span className={`pill ${hasAudio(cue) ? 'ok' : 'warn'}`}>
                                  {hasAudio(cue) ? 'Audio siap' : 'Belum di-render'}
                                </span>
                                <span className="hint">{cue.text.length}/{MAX_CUE_CHARS}</span>
                                <div className="cue-buttons">
                                  <button
                                    type="button"
                                    className="btn subtle small"
                                    onClick={() => void generateCue(cue)}
                                    disabled={rendering !== null || !cue.text.trim()}
                                  >
                                    Generate
                                  </button>
                                  <button
                                    type="button"
                                    className="btn subtle small"
                                    onClick={() => previewCue(cue)}
                                    disabled={!hasAudio(cue)}
                                  >
                                    {previewingId === cue.id ? 'Memutar…' : 'Putar'}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn subtle small danger"
                                    onClick={() => removeCue(cue.id)}
                                  >
                                    Hapus cue
                                  </button>
                                </div>
                              </div>

                              <details className="cue-adv">
                                <summary>Suara, kecepatan, dan level</summary>
                                <div className="cue-adv-grid">
                                  <label className="field">
                                    <span>Bagian</span>
                                    <select
                                      value={cue.sectionId}
                                      onChange={(event) =>
                                        updateCue(cue.id, {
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
                                    <span>Bahasa</span>
                                    <select
                                      value={cue.languageCode}
                                      onChange={(event) =>
                                        updateCue(cue.id, { languageCode: event.target.value })
                                      }
                                    >
                                      {LANGUAGE_OPTIONS.some((option) => option.value === cue.languageCode) ? null : (
                                        <option value={cue.languageCode}>{cue.languageCode}</option>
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
                                      value={cue.voice}
                                      placeholder="Default Google"
                                      onChange={(event) => updateCue(cue.id, { voice: event.target.value })}
                                    />
                                  </label>
                                  <label className="field">
                                    <span>Kecepatan ({cue.speakingRate.toFixed(2)}x)</span>
                                    <input
                                      type="number"
                                      min={0.5}
                                      max={1.5}
                                      step={0.05}
                                      value={cue.speakingRate}
                                      onChange={(event) =>
                                        updateCue(cue.id, {
                                          speakingRate: Math.min(
                                            1.5,
                                            Math.max(0.5, numberOr(event.target.value, 1)),
                                          ),
                                        })
                                      }
                                    />
                                  </label>
                                  <label className="field">
                                    <span>Volume cue ({Math.round(cue.gain * 100)}%)</span>
                                    <input
                                      type="range"
                                      min={0}
                                      max={1.5}
                                      step={0.05}
                                      value={cue.gain}
                                      onChange={(event) =>
                                        updateCue(cue.id, { gain: numberOr(event.target.value, 1) })
                                      }
                                    />
                                  </label>
                                  <label className="field">
                                    <span>Pan ({cue.pan === 0 ? 'tengah' : cue.pan < 0 ? `kiri ${Math.round(Math.abs(cue.pan) * 100)}%` : `kanan ${Math.round(cue.pan * 100)}%`})</span>
                                    <input
                                      type="range"
                                      min={-1}
                                      max={1}
                                      step={0.1}
                                      value={cue.pan}
                                      onChange={(event) =>
                                        updateCue(cue.id, { pan: numberOr(event.target.value, 0) })
                                      }
                                    />
                                  </label>
                                </div>
                              </details>
                            </div>
                          ))
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel render-panel" aria-label="Render semua cue">
            <div>
              <h2>Render TTS</h2>
              <p className="hint">
                Cue dibuat lewat tombol Generate atau sekaligus di sini. Audio yang sudah pernah dibuat
                diambil dari cache perangkat tanpa memanggil server lagi.
              </p>
            </div>
            <button
              type="button"
              className="btn primary"
              onClick={() => void renderAllCues()}
              disabled={rendering !== null || project.song.cues.length === 0}
            >
              {rendering ? `Merender ${rendering.done}/${rendering.total}…` : 'Render semua cue'}
            </button>
          </section>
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

function sectionCues(project: Project, section: Section): Cue[] {
  return project.song.cues
    .filter((cue) => cue.sectionId === section.id)
    .sort((a, b) => a.bar - b.bar || a.beat - b.beat);
}
