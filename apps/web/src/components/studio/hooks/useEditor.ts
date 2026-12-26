import { useState } from 'react';
import type { Selection, SectionCard } from '../types';

// These controls retain their values across Editor and Live Mode switches.
export function useEditor() {
  const [selection, setSelection] = useState<Selection>(null);
  const [pxPerSecond, setPxPerSecond] = useState(40);
  const [openSectionCard, setOpenSectionCard] = useState<SectionCard>('detail');
  return {
    selection,
    setSelection,
    pxPerSecond,
    setPxPerSecond,
    openSectionCard,
    setOpenSectionCard,
  };
}

export type EditorState = ReturnType<typeof useEditor>;
