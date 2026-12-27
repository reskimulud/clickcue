import { cueGrid } from './cuePlacement';
import type { Timeline, SnapMode } from './timeline';
import { newId, type Cue, type Song } from './types';

type Clip = Pick<
  Cue,
  'text' | 'languageCode' | 'voice' | 'speakingRate' | 'gain' | 'pan' | 'audioKey'
>;
export type CueClipboard = ReadonlyArray<{ offset: number; clip: Clip }>;

export function copyCues(
  timeline: Timeline,
  ids: ReadonlySet<string>,
  ready: (cue: Cue) => boolean,
): CueClipboard | null {
  const selected = timeline.cues.filter(({ cue }) => ids.has(cue.id));
  if (!selected.length || selected.length !== ids.size) return null;
  const { beatOf } = cueGrid(timeline);
  const first = beatOf(selected[0]!.cue);
  return selected.map(({ cue }) => {
    const { text, languageCode, voice, speakingRate, gain, pan } = cue;
    const clip: Clip = { text, languageCode, voice, speakingRate, gain, pan };
    if (cue.audioKey && ready(cue)) clip.audioKey = cue.audioKey;
    return { offset: beatOf(cue) - first, clip };
  });
}

export function placeCues(
  song: Song,
  timeline: Timeline,
  clipboard: CueClipboard,
  target: { playhead: number; snap?: SnapMode } | { after: Cue },
  hasClip: (key: string) => boolean,
) {
  const grid = cueGrid(timeline);
  const start =
    'after' in target
      ? grid.beatOf(target.after) + 1
      : grid.playheadBeat(target.playhead, target.snap);
  if (!clipboard.length || !grid.position(start)) return null;

  // Validate the entire group before creating identities or changing the song.
  const planned = [];
  for (const { offset, clip } of clipboard) {
    const position = grid.position(start + offset);
    if (!position || offset < 0) return null;
    const { audioKey, ...settings } = clip;
    planned.push({
      ...settings,
      ...position,
      ...(audioKey && hasClip(audioKey) ? { audioKey } : {}),
    });
  }

  const added = planned.map((cue) => ({ ...cue, id: newId() }));
  const cues = [...song.cues, ...added].sort((a, b) => grid.beatOf(a) - grid.beatOf(b));
  return { song: { ...song, cues }, ids: added.map((cue) => cue.id) };
}
