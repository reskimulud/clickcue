import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { Cue, CueAudio, Project } from './types';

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

export function parseMcue(bytes: Uint8Array): McueBundle {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error('File bukan arsip .mcue yang valid.');
  }
  const projectBytes = files['project.json'];
  if (!projectBytes) throw new Error('File .mcue tidak berisi project.json.');

  let parsed: unknown;
  try {
    parsed = JSON.parse(strFromU8(projectBytes));
  } catch {
    throw new Error('project.json di dalam .mcue rusak.');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('Format project tidak dikenal.');
  const candidate = parsed as Partial<Project>;
  if (candidate.format !== 1) throw new Error('Versi project tidak didukung.');
  if (!candidate.id || !candidate.song || !Array.isArray(candidate.song.sections)) {
    throw new Error('Struktur project tidak lengkap.');
  }

  const project: Project = {
    format: 1,
    id: candidate.id,
    updatedAt: candidate.updatedAt ?? new Date().toISOString(),
    song: {
      ...candidate.song,
      sections: candidate.song.sections ?? [],
      cues: candidate.song.cues ?? [],
      reference: candidate.song.reference ?? null,
      referenceGain: candidate.song.referenceGain ?? 0.7,
    },
    audio: {},
  };

  const audio: Record<string, CueAudio> = {};
  const storedAudio = candidate.audio ?? {};
  for (const key of Object.keys(storedAudio)) {
    const file = files[`audio/${key}.mp3`];
    if (!file) continue;
    audio[key] = {
      mimeType: storedAudio[key]?.mimeType ?? 'audio/mpeg',
      base64: bytesToBase64(file),
    };
    project.audio[key] = { mimeType: audio[key]!.mimeType };
  }

  return { project: cleanProject(project, audio), audio };
}
