import { parseClip } from '../../../api/src/contracts/mp3';
import { describeSong } from '../../../api/src/contracts/song-view';
import type { CloudSong } from './songPayload';
import { sectionDuration } from './timeline';
import { cueSignature, normalizeCueText } from './tts';
import type { CueAudio, Song } from './types';

type Entry<T> = { item: T; index: number };
type Pair<T> = { before?: Entry<T>; after?: Entry<T> };

function compare<T extends { id: string }>(before: T[], after: T[], order = false) {
  const previous = new Map(before.map((item, index) => [item.id, { item, index }]));
  const changes: Pair<T>[] = [];
  after.forEach((item, index) => {
    const from = previous.get(item.id);
    previous.delete(item.id);
    if (
      !from ||
      (order && index !== from.index) ||
      JSON.stringify(item) !== JSON.stringify(from.item)
    )
      changes.push({ before: from, after: { item, index } });
  });
  for (const before of previous.values()) changes.push({ before });
  return changes;
}

function length(song: Song) {
  return song.sections.reduce((sum, section) => sum + sectionDuration(section), 0);
}

// Compare actual arrangements. No assistant-supplied descriptions or new audio.
export function draftDiff(before: Song, after: CloudSong['song'], audio: Record<string, CueAudio>) {
  const cues = compare<Song['cues'][number]>(before.cues, after.cues);
  const silent = cues.flatMap(({ after }) => (after && !after.item.audioKey ? [after.item] : []));
  const words = new Map(silent.map((c) => [cueSignature(c), normalizeCueText(c.text)]));
  const lengths = new Map<string, number>();
  for (const cue of after.cues) {
    if ('audioKey' in cue && !lengths.has(cue.audioKey))
      lengths.set(cue.audioKey, parseClip(audio[cue.audioKey]?.base64)?.milliseconds ?? 0);
  }
  const view = describeSong(after, lengths);
  const names = new Map(view.cues.map((c) => [c.id, c.text]));
  const warnings = view.cues.flatMap((c) => {
    const problems: { cue: string; next?: string }[] = [];
    if (c.overlaps) problems.push({ cue: c.text, next: names.get(c.overlaps) });
    if (c.ends === null) problems.push({ cue: c.text });
    return problems;
  });
  return {
    sections: compare(before.sections, after.sections, true),
    cues,
    warnings,
    ready: cues.filter(
      ({ before, after }) => after?.item.audioKey && before?.item.audioKey !== after.item.audioKey,
    ).length,
    silent: silent.length,
    characters: [...words.values()].join('').length,
    before: length(before),
    after: length(after),
  };
}
