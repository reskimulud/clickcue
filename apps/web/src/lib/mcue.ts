import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { TICKS_PER_BEAT } from './types';
import type { Cue, CueAudio, Project, ReferenceTrack, Section, Song } from './types';

export const MCUE_EXTENSION = '.mcue';

export interface McueBundle {
  project: Project;
  audio: Record<string, CueAudio>;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function sha256Hex(data: string | ArrayBuffer | Uint8Array): Promise<string> {
  const bytes =
    typeof data === 'string'
      ? new TextEncoder().encode(data)
      : data instanceof Uint8Array
        ? data
        : new Uint8Array(data);
  const copy = bytes.slice() as Uint8Array<ArrayBuffer>;
  const digest = await crypto.subtle.digest('SHA-256', copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Keeps only cue audio that is referenced and actually present in memory.
 * Cues whose audio is missing lose `audioKey` so the UI asks for a re-render.
 */
export function cleanProject(project: Project, audio: Record<string, CueAudio>): Project {
  const cues = project.song.cues.map((cue): Cue => {
    if (cue.audioKey && audio[cue.audioKey]) return { ...cue };
    const { audioKey: _missing, ...rest } = cue;
    return rest;
  });
  const meta: Record<string, { mimeType: string }> = {};
  for (const cue of cues) {
    if (cue.audioKey) meta[cue.audioKey] = { mimeType: audio[cue.audioKey]!.mimeType };
  }
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    song: { ...project.song, cues },
    audio: meta,
  };
}

export function buildMcue(project: Project, audio: Record<string, CueAudio>): Uint8Array {
  const clean = cleanProject(project, audio);
  const files: Record<string, Uint8Array> = {
    'project.json': strToU8(JSON.stringify(clean, null, 2)),
  };
  for (const key of Object.keys(clean.audio)) {
    const item = audio[key];
    if (item) files[`audio/${key}.mp3`] = base64ToBytes(item.base64);
  }
  return zipSync(files, { level: 0 });
}

const MAX_MCUE_BYTES = 100 * 1024 * 1024;
const MAX_PROJECT_JSON_BYTES = 5 * 1024 * 1024;
const MAX_CUE_AUDIO_BYTES = 20 * 1024 * 1024;
const AUDIO_KEY_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const AUDIO_ENTRY_PATTERN = /^audio\/([A-Za-z0-9_-]{1,128})\.mp3$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function safeString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function safeNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, num));
}

const MAX_REFERENCES = 32;

function sanitizeReference(raw: unknown): ReferenceTrack | null {
  if (!isRecord(raw) || typeof raw.sha256 !== 'string') return null;
  const sha256 = raw.sha256.trim().slice(0, 128);
  if (!sha256) return null;
  return {
    name: safeString(raw.name, 'audio-referensi').slice(0, 255),
    size: Math.round(safeNumber(raw.size, 0, 0, Number.MAX_SAFE_INTEGER)),
    sha256,
    gain: safeNumber(raw.gain, 0.7, 0, 1.5),
    offset: safeNumber(raw.offset, 0, -3600, 3600),
  };
}

function cueTick(tick: unknown) {
  return typeof tick === 'number' && Number.isInteger(tick) && tick > 0 && tick < TICKS_PER_BEAT
    ? { tick }
    : {};
}

export function sanitizeSong(raw: unknown): Song {
  if (!isRecord(raw)) throw new Error('Invalid song structure.');
  const rawSections = Array.isArray(raw.sections) ? raw.sections : [];
  const sections: Section[] = [];
  for (const item of rawSections) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id) continue;
    sections.push({
      id: item.id.slice(0, 128),
      name: safeString(item.name, 'Section').slice(0, 40),
      bpm: safeNumber(item.bpm, 120, 20, 320),
      beatsPerBar: Math.round(safeNumber(item.beatsPerBar, 4, 1, 16)),
      beatUnit: item.beatUnit === 8 ? 8 : 4,
      bars: Math.round(safeNumber(item.bars, 4, 1, 999)),
      subdivision: item.subdivision === 2 ? 2 : 1,
    });
  }
  const sectionIds = new Set(sections.map((section) => section.id));

  const rawCues = Array.isArray(raw.cues) ? raw.cues : [];
  const cues: Cue[] = [];
  for (const item of rawCues) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id) continue;
    const sectionId = safeString(item.sectionId);
    if (!sectionIds.has(sectionId)) continue;
    const voice = safeString(item.voice).trim();
    cues.push({
      id: item.id.slice(0, 128),
      sectionId,
      bar: Math.round(safeNumber(item.bar, 1, 1, 999)),
      beat: Math.round(safeNumber(item.beat, 1, 1, 16)),
      ...cueTick(item.tick),
      text: safeString(item.text).slice(0, 300),
      languageCode: /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(safeString(item.languageCode))
        ? safeString(item.languageCode)
        : 'id-ID',
      voice: /^[A-Za-z0-9-]{1,64}$/.test(voice) ? voice : '',
      speakingRate: safeNumber(item.speakingRate, 1, 0.5, 1.5),
      gain: safeNumber(item.gain, 1, 0, 1.5),
      pan: safeNumber(item.pan, 0, -1, 1),
      ...(typeof item.audioKey === 'string' && AUDIO_KEY_PATTERN.test(item.audioKey)
        ? { audioKey: item.audioKey }
        : {}),
    });
  }

  const references: ReferenceTrack[] = [];
  const seenRefs = new Set<string>();
  const pushRef = (item: ReferenceTrack | null) => {
    if (!item || seenRefs.has(item.sha256) || references.length >= MAX_REFERENCES) return;
    seenRefs.add(item.sha256);
    references.push(item);
  };
  if (Array.isArray(raw.references)) {
    for (const item of raw.references) pushRef(sanitizeReference(item));
  } else if (isRecord(raw.reference)) {
    // Legacy single-reference projects stored the mix/offset at song level.
    pushRef(
      sanitizeReference({
        ...raw.reference,
        gain: raw.referenceGain,
        offset: raw.referenceOffset,
      }),
    );
  }

  return {
    title: safeString(raw.title, 'Song').slice(0, 120),
    sections,
    cues,
    references,
    clickGain: safeNumber(raw.clickGain, 1, 0, 1.5),
    cueGain: safeNumber(raw.cueGain, 1, 0, 1.5),
  };
}

export function parseMcue(bytes: Uint8Array): McueBundle {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_MCUE_BYTES) {
    throw new Error('Empty or oversized .mcue file (max 100 MB).');
  }
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (file) =>
        file.name === 'project.json'
          ? file.originalSize <= MAX_PROJECT_JSON_BYTES
          : AUDIO_ENTRY_PATTERN.test(file.name) && file.originalSize <= MAX_CUE_AUDIO_BYTES,
    });
  } catch {
    throw new Error('File is not a valid .mcue archive.');
  }
  const projectBytes = files['project.json'];
  if (!projectBytes) throw new Error('.mcue file does not contain project.json.');

  let parsed: unknown;
  try {
    parsed = JSON.parse(strFromU8(projectBytes));
  } catch {
    throw new Error('project.json inside .mcue is corrupted.');
  }
  if (!isRecord(parsed)) throw new Error('Unknown project format.');
  if (parsed.format !== 1) throw new Error('Unsupported project version.');
  if (typeof parsed.id !== 'string' || !parsed.id) {
    throw new Error('Incomplete project structure.');
  }

  const song = sanitizeSong(parsed.song);
  const project: Project = {
    format: 1,
    id: parsed.id.slice(0, 128),
    updatedAt: safeString(parsed.updatedAt, new Date().toISOString()),
    song,
    audio: {},
  };

  const audio: Record<string, CueAudio> = {};
  const storedAudio = isRecord(parsed.audio) ? parsed.audio : {};
  for (const key of Object.keys(storedAudio)) {
    if (!AUDIO_KEY_PATTERN.test(key)) continue;
    const file = files[`audio/${key}.mp3`];
    if (!file) continue;
    const meta = storedAudio[key];
    audio[key] = {
      mimeType: isRecord(meta) ? safeString(meta.mimeType, 'audio/mpeg') : 'audio/mpeg',
      base64: bytesToBase64(file),
    };
    project.audio[key] = { mimeType: audio[key]!.mimeType };
  }

  return { project: cleanProject(project, audio), audio };
}
