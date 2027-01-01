import { parseClip } from '../../../api/src/contracts/mp3';
import { toCloudSong, type CloudSong } from '../../../api/src/contracts/song';
import { sha256Hex } from './mcue';
import type { CueAudio, Song } from './types';

export { SONG_SCHEMA, toCloudSong, type CloudSong } from '../../../api/src/contracts/song';

export async function clipHash(base64: string) {
  const clip = parseClip(base64);
  if (clip) return sha256Hex(clip.audio);
}

// Rebuild in wire order because PostgreSQL JSONB does not preserve key order.
export function songDigest({ song, clips }: CloudSong) {
  const clean = toCloudSong(song, clips);
  return sha256Hex(JSON.stringify([clean.song, clean.clips]));
}

/** Only audio referenced by a cue is eligible for upload. */
export async function describeSong(song: Song, audio: Record<string, CueAudio>) {
  const hashes = new Map<string, string>();
  const cues = [];
  for (const cue of song.cues) {
    const { audioKey, ...silent } = cue;
    if (!audioKey || !Object.hasOwn(audio, audioKey)) {
      cues.push(silent);
      continue;
    }
    if (!hashes.has(audioKey)) {
      const hash = await clipHash(audio[audioKey].base64);
      if (!hash) throw new Error('Invalid cue MP3');
      hashes.set(audioKey, hash);
    }
    cues.push(cue);
  }
  return toCloudSong({ ...song, cues }, Object.fromEntries(hashes));
}
