import { base64ToBytes, sanitizeSong, sha256Hex } from '../../web/src/lib/mcue';
import type { Cue, ReferenceTrack, Section, Song } from '../../web/src/lib/types';

/**
 * Raise this whenever the fields below change. Studio drops song fields it does
 * not know, so an older version must not save over a newer song.
 */
export const SONG_SCHEMA = 1;

export const MAX_CLIP_BYTES = 1024 * 1024;

/** `clips` maps the audio key of a cue to the fingerprint of its MP3 file. */
export type CloudSong = { song: Song; clips: Record<string, string> };

// `true` sends a field and `false` keeps it on the device. A new field in the
// web types fails the type check here until someone makes that choice.
type Fields<T> = Record<keyof T, boolean>;

const SONG: Fields<Song> = {
  title: true,
  sections: true,
  cues: true,
  references: true,
  clickGain: true,
  cueGain: true,
};
const SECTION: Fields<Section> = {
  id: true,
  name: true,
  bpm: true,
  beatsPerBar: true,
  beatUnit: true,
  bars: true,
  subdivision: true,
};
const CUE: Fields<Cue> = {
  id: true,
  sectionId: true,
  bar: true,
  beat: true,
  tick: true,
  text: true,
  languageCode: true,
  voice: true,
  speakingRate: true,
  gain: true,
  pan: true,
  audioKey: true,
};
const REFERENCE: Fields<ReferenceTrack> = {
  name: true,
  size: true,
  sha256: true,
  gain: true,
  offset: true,
};

function pick<T extends object>(item: T, fields: Fields<T>): T {
  const names = (Object.keys(fields) as (keyof T)[]).filter(
    (name) => fields[name] && item[name] !== undefined,
  );
  return Object.fromEntries(names.map((name) => [name, item[name]])) as T;
}

/**
 * Builds the only song data that may leave the device. The browser uses it
 * before sending and the server uses it again before storing.
 */
export function toCloudSong(raw: unknown, clips: Record<string, unknown>): CloudSong {
  const song = sanitizeSong(raw);
  const used: [string, string][] = [];
  const cues = song.cues.map((cue) => {
    const { audioKey, ...silent } = pick(cue, CUE);
    const hash = audioKey && Object.hasOwn(clips, audioKey) ? clips[audioKey] : undefined;
    if (!audioKey || typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) return silent;
    used.push([audioKey, hash]);
    return { ...silent, audioKey };
  });
  return {
    song: {
      ...pick(song, SONG),
      sections: song.sections.map((section) => pick(section, SECTION)),
      cues,
      // A file name helps the musician find the recording. A folder does not.
      references: song.references.map((track) => ({
        ...pick(track, REFERENCE),
        name: track.name.split(/[\\/]/).at(-1)!,
      })),
    },
    clips: Object.fromEntries(used),
  };
}

/** Equal songs have equal digests. Timestamps differ on every save. */
export function songDigest({ song, clips }: CloudSong): Promise<string> {
  return sha256Hex(JSON.stringify([song, clips]));
}

/** The fingerprint of a cue recording, or nothing when it is not a short MP3 file. */
export async function clipHash(base64: string): Promise<string | undefined> {
  if (base64.length > (MAX_CLIP_BYTES * 4) / 3 + 4) return;
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(base64);
  } catch {
    return;
  }
  const id3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const frame = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  if (bytes.length > MAX_CLIP_BYTES || !(id3 || frame)) return;
  return sha256Hex(bytes);
}
