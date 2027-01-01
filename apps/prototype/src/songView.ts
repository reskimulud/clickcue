import { buildTimeline, cuePositionAt } from '../../web/src/lib/timeline';
import type { Song } from '../../web/src/lib/types';

/** The length of each recording in milliseconds, by the audio key of its cue. */
export type Lengths = ReadonlyMap<string, number>;

/** When each recorded cue stops speaking, and the cue it runs into. */
function speechEnds(song: Song, lengths: Lengths) {
  const timeline = buildTimeline(song);
  return new Map(
    timeline.cues.flatMap(({ time, cue }, index) => {
      const length = cue.audioKey && lengths.get(cue.audioKey);
      if (!length) return [];
      const end = time + length / 1000;
      const at = end > timeline.duration ? null : cuePositionAt(timeline, end, 'off');
      const next = timeline.cues[index + 1];
      const speech = {
        seconds: length / 1000,
        ends: at && { section: at.sectionId, bar: at.bar, beat: at.beat, tick: at.tick ?? 0 },
        // Less than a millisecond is a rounding error.
        overlaps: next && next.time < end - 0.001 ? next.cue.id : undefined,
      };
      return [[cue.id, speech] as const];
    }),
  );
}

/** What an assistant can see of a song. Everything else stays private. */
export function describeSong(song: Song, lengths: Lengths = new Map()) {
  const speech = speechEnds(song, lengths);
  return {
    sections: song.sections.map(({ id, name, bpm, beatsPerBar, beatUnit, bars, subdivision }) => ({
      id,
      name,
      bpm,
      beatsPerBar,
      beatUnit,
      bars,
      subdivision,
    })),
    cues: song.cues.map(({ id, sectionId, bar, beat, tick = 0, text, languageCode }) => ({
      id,
      section: sectionId,
      bar,
      beat,
      tick,
      text,
      language: languageCode,
      ...speech.get(id),
    })),
  };
}
