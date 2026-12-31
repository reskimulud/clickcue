import { useState } from 'react';
import type { StudioProject } from './useProject';
import type { StudioLayoutKind } from './useStudioLayout';

// These controls retain their values across Editor and Live Mode switches.
export function useEditor(
  { selection, setSelection }: StudioProject['history'],
  layout: StudioLayoutKind = 'wide',
) {
  const [inspectorOpen, setInspectorOpen] = useState(layout === 'wide');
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
