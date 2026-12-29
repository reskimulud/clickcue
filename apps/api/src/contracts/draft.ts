import type { CloudSong } from './song.js';

type Song = CloudSong['song'];
type Section = Song['sections'][number];
type Cue = Song['cues'][number] & { audioKey?: string };

// Studio builds with only the wire contracts. Keep the Zod DTO on the API side.
type SectionFields = Pick<Section, 'name' | 'bpm' | 'beatsPerBar' | 'bars' | 'subdivision'> & {
  beatUnit: 4 | 8;
};
type CueFields = Pick<Cue, 'bar' | 'beat' | 'tick' | 'text'> & {
  section: string;
  language: string;
};
export type Change =
  | ({ action: 'add_section'; id: string; after: string | null } & SectionFields)
  | ({ action: 'update_section'; id: string } & Partial<SectionFields>)
  | { action: 'move_section'; id: string; after: string | null }
  | { action: 'remove_section'; id: string }
  | ({ action: 'add_cue' } & CueFields)
  | ({ action: 'update_cue'; id: string } & Partial<CueFields>)
  | { action: 'remove_cue'; id: string };

type Code =
  | 'UNKNOWN_SECTION'
  | 'UNKNOWN_CUE'
  | 'SECTION_ID_TAKEN'
  | 'CUE_ID_TAKEN'
  | 'CUE_OUTSIDE_SECTION'
  | 'NO_SECTIONS_LEFT'
  | 'NOTHING_CHANGED';
export type Problem = { code: Code; change?: number; cue?: string };

export class DraftError extends Error {
  constructor(readonly problems: Problem[]) {
    super(problems.map(({ code }) => code).join());
  }
}

const defined = <T extends object>(item: T) =>
  Object.fromEntries(Object.entries(item).filter(([, value]) => value !== undefined)) as T;

/**
 * Applies a draft to a copy of the song. A wrong value is an error, because
 * correcting it silently would show the musician something nobody proposed.
 * `makeId` gets the assistant's name for a new section, or `change-3` for a new cue.
 */
export function applyDraft(
  base: Song,
  changes: Change[],
  makeId: (name: string) => string = (name) => name,
): Song {
  const song = structuredClone(base);
  const added = new Map<string, string>();
  const addedCues = new Map<string, string>();
  const problems: Problem[] = [];
  // The last change that could have moved a cue out of its section.
  const placed = new Map<string, number>();
  const resized = new Map<string, number>();

  const sectionAt = (name: string) =>
    song.sections.findIndex((item) => item.id === (added.get(name) ?? name));
  const isMissing = (name: string | null) => name !== null && sectionAt(name) < 0;
  const insert = (item: Section, previous: string | null) =>
    void song.sections.splice(previous === null ? 0 : sectionAt(previous) + 1, 0, item);
  function place(item: Cue, change: Extract<Change, { action: 'add_cue' | 'update_cue' }>) {
    const { section: name, bar, beat, tick, text, language } = change;
    if (name !== undefined) {
      const target = song.sections[sectionAt(name)];
      if (!target) return 'UNKNOWN_SECTION';
      item.sectionId = target.id;
    }
    if (language !== undefined && language !== item.languageCode) {
      item.voice = '';
      delete item.audioKey;
    }
    if (text !== undefined && text !== item.text) delete item.audioKey;
    Object.assign(item, defined({ bar, beat, tick, text, languageCode: language }));
    if (!item.tick) delete item.tick;
  }

  function apply(change: Change, index: number): Code | undefined {
    if (change.action === 'add_cue') {
      const alias = `change-${index}`;
      const id = makeId(alias);
      if (song.cues.some((c) => c.id === alias || c.id === id)) return 'CUE_ID_TAKEN';
      addedCues.set(alias, id);
      const item: Cue = {
        id,
        sectionId: change.section,
        bar: change.bar,
        beat: change.beat,
        text: change.text,
        languageCode: change.language,
        voice: '',
        speakingRate: 1,
        gain: 1,
        pan: 0,
      };
      placed.set(item.id, index);
      const code = place(item, change);
      if (!code) song.cues.push(item);
      return code;
    }
    if (change.action === 'update_cue' || change.action === 'remove_cue') {
      const id = addedCues.get(change.id) ?? change.id;
      const at = song.cues.findIndex((item) => item.id === id);
      if (at < 0) return 'UNKNOWN_CUE';
      if (change.action === 'remove_cue') return void song.cues.splice(at, 1);
      if ((change.section ?? change.bar ?? change.beat ?? change.tick) !== undefined)
        placed.set(id, index);
      return place(song.cues[at], change);
    }
    return editSection(change, index);
  }

  function editSection(
    change: Extract<Change, { action: `${string}_section` }>,
    index: number,
  ): Code | undefined {
    const at = sectionAt(change.id);
    if (change.action === 'add_section') {
      if (at >= 0 || added.has(change.id)) return 'SECTION_ID_TAKEN';
      if (isMissing(change.after)) return 'UNKNOWN_SECTION';
      const { action: _action, id: name, after: previous, ...fields } = change;
      const item = { id: makeId(name), ...fields };
      added.set(name, item.id);
      return insert(item, previous);
    }
    if (at < 0) return 'UNKNOWN_SECTION';
    if (change.action === 'move_section' && (isMissing(change.after) || change.after === change.id))
      return 'UNKNOWN_SECTION';
    if (change.action === 'update_section') {
      const { action: _action, id: _id, ...fields } = change;
      Object.assign(song.sections[at], defined(fields));
      if (fields.bars ?? fields.beatsPerBar) resized.set(song.sections[at].id, index);
      return;
    }
    if (change.action !== 'move_section' && change.action !== 'remove_section')
      return 'UNKNOWN_SECTION';
    const [item] = song.sections.splice(at, 1);
    if (change.action === 'move_section') return insert(item, change.after);
    song.cues = song.cues.filter(({ sectionId }) => sectionId !== item.id);
  }

  changes.forEach((change, index) => {
    const code = apply(change, index);
    if (code) problems.push({ code, change: index });
  });
  const sections = new Map(song.sections.map((s) => [s.id, s]));
  // After a failed change, the remaining positions would mean nothing.
  for (const { id: cueId, sectionId, bar, beat } of problems.length ? [] : song.cues) {
    const { bars, beatsPerBar } = sections.get(sectionId)!;
    // Studio keeps cues that an earlier edit left outside. Only new ones count.
    const change = Math.max(placed.get(cueId) ?? -1, resized.get(sectionId) ?? -1);
    if (change >= 0 && (bar > bars || beat > beatsPerBar))
      problems.push({ code: 'CUE_OUTSIDE_SECTION', change, cue: cueId });
  }
  if (!song.sections.length) problems.push({ code: 'NO_SECTIONS_LEFT' });
  if (!problems.length && JSON.stringify(song) === JSON.stringify(base))
    problems.push({ code: 'NOTHING_CHANGED' });
  if (problems.length) throw new DraftError(problems);
  return song;
}
