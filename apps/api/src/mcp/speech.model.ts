import { createHash } from 'node:crypto';
import { cueSignature, recordedCues, changedSilent } from '../contracts/speech.js';
import type { CloudSong } from '../contracts/song.js';
import { validateTtsInput } from '../tts/limits.js';
import type { SpeechInput } from './draft.dto.js';

type Song = CloudSong['song'];
export const speechLifetime = 7 * 86400000;

export class SpeechError extends Error {
  constructor(
    readonly code:
      | 'UNKNOWN_CUE'
      | 'SPEECH_NOT_ALLOWED'
      | 'SPEECH_LIMIT'
      | 'SPEECH_BUSY'
      | 'SPEECH_UNAVAILABLE'
      | 'SPEECH_THROTTLED',
    readonly charactersLeft?: number,
  ) {
    super(code);
  }
}

const keyOf = (signature: string) => createHash('sha256').update(signature).digest('hex');

export function requests(song: Song, lines: SpeechInput['lines'], lengths: Map<string, number>) {
  const known = recordedCues(song.cues);
  const cues = new Map(song.cues.map((c) => [c.id, c]));
  return lines.map(({ text, language, cue: id }) => {
    const cue = id === undefined ? undefined : cues.get(id);
    if (id !== undefined && !cue) throw new SpeechError('UNKNOWN_CUE');
    const parsed = validateTtsInput({
      text,
      languageCode: language,
      voice: cue?.languageCode === language ? cue.voice : '',
      speakingRate: cue?.speakingRate ?? 1,
    });
    if (!parsed.ok) throw new SpeechError('SPEECH_NOT_ALLOWED');
    const signature = cueSignature(parsed.value);
    const key = keyOf(signature);
    const recorded = known.get(signature);
    const duration = recorded ? lengths.get(recorded) : undefined;
    return { key, input: parsed.value, duration };
  });
}

// Only changed cues can acquire speech. The song revision itself remains immutable.
export function proposalSpeech(before: Song, after: Song) {
  const recorded = recordedCues(before.cues);
  const waiting = new Map<string, string>();
  for (const cue of changedSilent(before.cues, after.cues)) {
    const signature = cueSignature(cue);
    const existing = recorded.get(signature);
    if (existing) cue.audioKey = existing;
    else waiting.set(cue.id, keyOf(signature));
  }
  return waiting;
}
