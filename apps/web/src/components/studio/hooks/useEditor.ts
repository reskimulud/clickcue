import { useState } from 'react';
import type { StudioProject } from './useProject';

// These controls retain their values across Editor and Live Mode switches.
export function useEditor({ selection, setSelection }: StudioProject['history']) {
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [pxPerSecond, setPxPerSecond] = useState(40);
  return {
    inspectorOpen,
    setInspectorOpen,
    selection,
    setSelection,
    pxPerSecond,
    setPxPerSecond,
  };
}

export type EditorState = ReturnType<typeof useEditor>;
