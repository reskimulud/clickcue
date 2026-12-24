import type { Locale } from './i18n';

export const MAX_CUE_CHARS = 300;

export interface Section {
  id: string;
  name: string;
  bpm: number;
  beatsPerBar: number;
  beatUnit: number;
  bars: number;
  subdivision: 1 | 2;
}

export interface Cue {
  id: string;
  sectionId: string;
  bar: number;
  beat: number;
  text: string;
  languageCode: string;
  voice: string;
  speakingRate: number;
  gain: number;
  pan: number;
  audioKey?: string;
}

export interface ReferenceInfo {
  name: string;
  size: number;
  sha256: string;
}

export interface Song {
  title: string;
  sections: Section[];
  cues: Cue[];
  reference: ReferenceInfo | null;
  referenceGain: number;
  clickGain: number;
  cueGain: number;
  /** Timeline second where the reference file's 0:00 starts (positive delays it). */
  referenceOffset: number;
}

export interface CueAudio {
  mimeType: string;
  base64: string;
}

/** Stored form of a project: audio bytes live in the audio/ ZIP entries or IndexedDB cache. */
export interface Project {
  format: 1;
  id: string;
  updatedAt: string;
  song: Song;
  audio: Record<string, { mimeType: string }>;
}

export function newId(): string {
  return crypto.randomUUID();
}

export function createDefaultProject(locale: Locale = 'en'): Project {
  return {
    format: 1,
    id: newId(),
    updatedAt: new Date().toISOString(),
    song: {
      title: locale === 'id' ? 'Lagu Baru' : 'New Song',
      sections: [
        {
          id: newId(),
          name: 'Verse',
          bpm: 120,
          beatsPerBar: 4,
          beatUnit: 4,
          bars: 8,
          subdivision: 1,
        },
      ],
      cues: [],
      reference: null,
      referenceGain: 0.7,
      clickGain: 1,
      cueGain: 1,
      referenceOffset: 0,
    },
    audio: {},
  };
}

export function defaultCue(sectionId: string): Cue {
  return {
    id: newId(),
    sectionId,
    bar: 1,
    beat: 1,
    text: '',
    languageCode: 'id-ID',
    voice: '',
    speakingRate: 1,
    gain: 1,
    pan: 0,
  };
}
