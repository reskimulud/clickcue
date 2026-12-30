import { changedSilent, recordedCues } from '../../../api/src/contracts/speech';
import { hashPattern, MAX_SONG_CLIP_BYTES } from '../../../api/src/contracts/song';
import { draftApi, SyncError, type WaitingDraft } from './cloudApi';
import { parseClip } from '../../../api/src/contracts/mp3';
import { sha256Hex } from './mcue';
import { cueCacheKey, cueSignature } from './tts';
import type { CueAudio, Song } from './types';

// Work only on the proposed copy. Nothing enters IndexedDB until the musician
// accepts this exact version, and a preview never calls the voice provider.
export async function draftAudio(
  api: ReturnType<typeof draftApi>,
  project: string,
  draft: WaitingDraft,
  before: Song,
  after: Song,
  audio: Record<string, CueAudio>,
) {
  const existing = recordedCues(before.cues);
  const keys = draft.speech ?? [];
  if (!Array.isArray(keys) || keys.length > 200 || keys.some((key) => !hashPattern.test(key)))
    throw new SyncError('rejected');
  const expected = new Set(keys);
  const used = new Set<string>();
  for (const cue of changedSilent(before.cues, after.cues)) {
    const local = existing.get(cueSignature(cue));
    if (local) cue.audioKey = local;
    else {
      const key = await cueCacheKey(cue);
      if (expected.has(key)) {
        used.add(key);
        cue.audioKey = key;
      } else if (Object.hasOwn(audio, key)) cue.audioKey = key;
    }
  }
  if (used.size !== keys.length) throw new SyncError('rejected');
  if (!keys.length) return audio;
  const merged = { ...audio };
  let bytes = 0;
  for (let offset = 0; offset < keys.length;) {
    const { clips } = await api.speech(project, draft.id, offset);
    if (!clips?.length) throw new SyncError('rejected');
    for (const { key, hash, base64 } of clips) {
      const clip = parseClip(base64);
      if (key !== keys[offset++] || !clip || (await sha256Hex(clip.audio)) !== hash)
        throw new SyncError('rejected');
      bytes += clip.size;
      if (bytes > MAX_SONG_CLIP_BYTES) throw new SyncError('rejected');
      merged[key] = { base64, mimeType: 'audio/mpeg' };
    }
  }
  return merged;
}
