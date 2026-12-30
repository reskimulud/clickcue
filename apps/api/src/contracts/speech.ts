export interface TtsRequest {
  text: string;
  languageCode: string;
  voice: string;
  speakingRate: number;
}

export function normalizeCueText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export function cueSignature(req: TtsRequest): string {
  return JSON.stringify([
    req.languageCode.trim(),
    req.voice.trim(),
    req.speakingRate.toFixed(2),
    normalizeCueText(req.text),
  ]);
}

type SpokenCue = TtsRequest & { id: string; audioKey?: string };

// A Studio recording may still have a legacy opaque cache key. Match it by
// its synthesis inputs, never by text alone or a client-provided key alone.
export function recordedCues(cues: SpokenCue[]) {
  const known = new Map<string, string>();
  for (const cue of cues) if (cue.audioKey) known.set(cueSignature(cue), cue.audioKey);
  return known;
}

export function changedSilent(before: SpokenCue[], after: SpokenCue[]) {
  const unchanged = new Set(before.map((cue) => JSON.stringify(cue)));
  return after.filter((cue) => !cue.audioKey && !unchanged.has(JSON.stringify(cue)));
}
export const speechLimit = 5000;
