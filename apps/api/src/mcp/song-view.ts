import type { CloudSong } from '../contracts/song.js';
import { TICKS_PER_BEAT } from './draft.dto.js';

type Song = CloudSong['song'];

// Match Studio's tick rounding across tempo and meter changes without expanding
// a whole song into individual click events or reading any MP3 bytes.
function timing(song: Song, lengths: ReadonlyMap<string, number>) {
  let duration = 0;
  const spans = song.sections.map(({ id, bpm, beatUnit, bars, beatsPerBar }) => {
    const start = duration;
    const seconds = (60 / bpm) * (4 / beatUnit);
    const beats = bars * beatsPerBar;
    duration += beats * seconds;
    return { id, start, seconds, beats, bars, beatsPerBar };
  });
  const byId = new Map(spans.map((span) => [span.id, span]));
  function position(time: number) {
    if (time > duration) return null;
    let left = 0,
      right = spans.length;
    while (left + 1 < right) {
      const middle = Math.floor((left + right) / 2);
      if (spans[middle].start <= time) left = middle;
      else right = middle;
    }
    const span = spans[left];
    const ticks = Math.round(((time - span.start) / span.seconds) * TICKS_PER_BEAT);
    const limit = span.beats * TICKS_PER_BEAT;
    if (ticks >= limit && spans[left + 1])
      return { section: spans[left + 1].id, bar: 1, beat: 1, tick: 0 };
    const at = Math.min(ticks, limit - 1);
    const beat = Math.floor(at / TICKS_PER_BEAT);
    return {
      section: span.id,
      bar: Math.floor(beat / span.beatsPerBar) + 1,
      beat: (beat % span.beatsPerBar) + 1,
      tick: at % TICKS_PER_BEAT,
    };
  }

  const ordered = song.cues
    .map((cue) => {
      const span = byId.get(cue.sectionId)!;
      const beat =
        (Math.min(cue.bar, span.bars) - 1) * span.beatsPerBar +
        Math.min(cue.beat, span.beatsPerBar) -
        1;
      return { cue, time: span.start + (beat + (cue.tick ?? 0) / TICKS_PER_BEAT) * span.seconds };
    })
    .sort((a, b) => a.time - b.time);
  return new Map(
    ordered.flatMap(({ cue, time }, index) => {
      const ms = 'audioKey' in cue && lengths.get(cue.audioKey);
      if (!ms) return [];
      const end = time + ms / 1000;
      const next = ordered[index + 1];
      const overlaps = next && next.time < end - 0.001 ? next.cue.id : undefined;
      return [[cue.id, { seconds: ms / 1000, ends: position(end), overlaps }] as const];
    }),
  );
}

// Never spread a song, section or cue into an MCP result.
export function describeSong(song: Song, lengths: ReadonlyMap<string, number>) {
  const speech = timing(song, lengths);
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
    cues: song.cues.map((cue) => ({
      id: cue.id,
      section: cue.sectionId,
      bar: cue.bar,
      beat: cue.beat,
      tick: cue.tick ?? 0,
      text: cue.text,
      language: cue.languageCode,
      ...speech.get(cue.id),
    })),
  };
}
