import { selectCues } from '@/lib/cueSelection';
import { useState } from 'react';
import { newId, type Section } from '@/lib/types';
import { duplicateSection, moveSection } from '@/lib/sections';
import type { Translate, SetSelection } from '../types';
import type { StudioProject } from './useProject';
import type { Playback } from './usePlayback';

export function useSections(
  { project, updateSong }: StudioProject,
  tt: Translate,
  setSelection: SetSelection,
  { setLiveSection }: Playback,
) {
  const [openSectionCard, setOpenSectionCard] = useState<'order' | 'detail' | null>('detail');
  function toggleCard(card: 'order' | 'detail') {
    setOpenSectionCard((open) => (open === card ? null : card));
  }

  function addSection() {
    const id = newId();
    updateSong((song) => ({
      ...song,
      sections: [
        ...song.sections,
        {
          id,
          name: tt('inspector.section-number', song.sections.length + 1),
          bpm: 120,
          beatsPerBar: 4,
          beatUnit: 4,
          bars: 4,
          subdivision: 1,
        },
      ],
    }));
    setSelection({ kind: 'section', id });
  }

  function updateSection(id: string, patch: Partial<Section>, typing = 'name' in patch) {
    updateSong(
      (song) => ({
        ...song,
        sections: song.sections.map((section) =>
          section.id === id ? { ...section, ...patch } : section,
        ),
      }),
      typing ? JSON.stringify(['section', id, Object.keys(patch)[0]]) : undefined,
    );
  }

  function duplicateSectionById(id: string) {
    const result = duplicateSection(project.song, id, tt('inspector.copy-prefix'));
    if (!result) return;
    updateSong(() => result.song);
    setSelection({ kind: 'section', id: result.sectionId });
  }

  function reorderSection(id: string, target: number) {
    updateSong((song) => {
      const { sections } = song;
      const from = sections.findIndex((section) => section.id === id);
      if (from < 0 || from === target) return song;
      return { ...song, sections: moveSection(sections, from, target) };
    });
  }

  function removeSection(id: string) {
    const section = project.song.sections.find((item) => item.id === id);
    if (!section) return;
    const cueCount = project.song.cues.filter((cue) => cue.sectionId === id).length;
    if (
      cueCount > 0 &&
      !window.confirm(tt('notify.remove-section.confirm', section.name, cueCount))
    ) {
      return;
    }
    updateSong((song) => ({
      ...song,
      sections: song.sections.filter((item) => item.id !== id),
      cues: song.cues.filter((cue) => cue.sectionId !== id),
    }));
    setSelection((prev) => {
      if (!prev) return prev;
      if (prev.kind === 'cues') {
        const removed = new Set(
          project.song.cues.filter((c) => c.sectionId === id).map((c) => c.id),
        );
        return selectCues(
          prev.ids.filter((key) => !removed.has(key)),
          prev.anchor,
        );
      }
      if (prev.kind === 'section' && prev.id === id) return null;
      if (
        prev.kind === 'cue' &&
        project.song.cues.some((cue) => cue.id === prev.id && cue.sectionId === id)
      ) {
        return null;
      }
      return prev;
    });
    setLiveSection((index) => Math.max(0, Math.min(index, project.song.sections.length - 2)));
  }

  return {
    openSectionCard,
    toggleCard,
    reorderSection,
    addSection,
    updateSection,
    duplicateSectionById,
    removeSection,
  };
}

export type Sections = ReturnType<typeof useSections>;
