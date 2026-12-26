import { useState } from 'react';
import type { Selection } from '../types';

// These controls retain their values across Editor and Live Mode switches.
export function useEditor() {
  const [selection, setSelection] = useState<Selection>(null);
  const [pxPerSecond, setPxPerSecond] = useState(40);
  return {
    selection,
    setSelection,
    pxPerSecond,
    setPxPerSecond,
  };
}

export type EditorState = ReturnType<typeof useEditor>;
