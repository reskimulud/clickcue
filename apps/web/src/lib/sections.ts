import { newId, type Cue, type Section, type Song } from './types';

/** Append a copy of a section (and its cues) to the end of the song. */
export function duplicateSection(
  song: Song,
  sourceId: string,
  namePrefix = 'Copy of ',
): { song: Song; sectionId: string } | null {
  const source = song.sections.find((section) => section.id === sourceId);
  if (!source) return null;
  const sectionId = newId();
  const copy: Section = {
    ...source,
    id: sectionId,
    name: `${namePrefix}${source.name}`.slice(0, 40),
  };
  const copiedCues: Cue[] = song.cues
    .filter((cue) => cue.sectionId === sourceId)
    .map((cue) => ({ ...cue, id: newId(), sectionId }));
  return {
    sectionId,
    song: {
      ...song,
      sections: [...song.sections, copy],
      cues: [...song.cues, ...copiedCues],
    },
  };
}

/** Return a reordered copy of the sections array. */
export function moveSection(sections: Section[], from: number, to: number): Section[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= sections.length ||
    to >= sections.length
  ) {
    return sections;
  }
  const next = sections.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}
