import { cueSignature, normalizeCueText } from '../../web/src/lib/tts';
import type { Cue, Section, Song } from '../../web/src/lib/types';

/** The same item in both songs. One side is missing when it was added or removed. */
type Pair<T> = { before?: T; after?: T };
export type CueChange = Pair<Cue>;
export type SectionChange = Pair<Section> & { moved: boolean; cues: CueChange[]; sameCues: number };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const position = (a: Cue, b: Cue) =>
  a.bar - b.bar || a.beat - b.beat || (a.tick ?? 0) - (b.tick ?? 0);

/** The fewest sections that had to move to explain the new order. */
function movedSections(before: Section[], after: Section[]) {
  const places = new Map(before.map(({ id }, index) => [id, index]));
  const kept = after.filter(({ id }) => places.has(id)).map(({ id }) => id);
  const runs: string[][] = [];
  for (const id of kept) {
    const fits = runs.filter((run) => places.get(run.at(-1)!)! < places.get(id)!);
    runs.push([...fits.reduce((best, run) => (run.length > best.length ? run : best), []), id]);
  }
  const still = runs.reduce((best, run) => (run.length > best.length ? run : best), []);
  return new Set(kept.filter((id) => !still.includes(id)));
}

/**
 * Compares the two songs, never the assistant's own description. Each section
 * of the new song comes in its new place, followed by the removed ones.
 */
export function compareSongs(before: Song, after: Song): SectionChange[] {
  const moved = movedSections(before.sections, after.sections);
  const oldCues = new Map(before.cues.map((cue) => [cue.id, cue]));
  const newCues = new Map(after.cues.map((cue) => [cue.id, cue]));

  function row(section: Section, pair: Pair<Section>): SectionChange {
    const inside = (cue: Cue) => cue.sectionId === section.id;
    const cues: CueChange[] = [
      ...after.cues.filter(inside).map((cue) => ({ before: oldCues.get(cue.id), after: cue })),
      ...before.cues
        .filter((cue) => inside(cue) && !newCues.has(cue.id))
        .map((cue) => ({ before: cue })),
    ].sort((a: CueChange, b: CueChange) => position(a.after ?? a.before!, b.after ?? b.before!));
    const changed = cues.filter((cue) => !same(cue.before, cue.after));
    return {
      ...pair,
      moved: moved.has(section.id),
      cues: changed,
      sameCues: cues.length - changed.length,
    };
  }
  return [
    ...after.sections.map((section) =>
      row(section, { before: before.sections.find(({ id }) => id === section.id), after: section }),
    ),
    ...before.sections
      .filter(({ id }) => !after.sections.some((section) => section.id === id))
      .map((section) => row(section, { before: section })),
  ];
}

/** How many changed cues got new speech, and how many stay silent for now. */
export function countVoices(before: Song, after: Song) {
  const old = new Map(before.cues.map((cue) => [cue.id, cue]));
  const changed = after.cues.filter((cue) => !same(old.get(cue.id), cue));
  const silent = changed.filter(({ audioKey }) => !audioKey);
  // Equal words are generated only once.
  const texts = new Map(silent.map((cue) => [cueSignature(cue), normalizeCueText(cue.text)]));
  return {
    ready: changed.filter(({ id, audioKey }) => audioKey && audioKey !== old.get(id)?.audioKey)
      .length,
    silent: silent.length,
    characters: [...texts.values()].join('').length,
  };
}
