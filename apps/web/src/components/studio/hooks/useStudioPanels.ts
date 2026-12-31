import { useRef, useState } from 'react';
import type { EditorState } from './useEditor';
import type { ResponsiveAction, ResponsivePanel } from '../editor/ResponsiveActions';

export function useStudioPanels(editor: EditorState) {
  const [panel, setPanel] = useState<ResponsivePanel | null>(null);
  const [inspectorExpanded, setInspectorExpanded] = useState(false);
  const opener = useRef<HTMLElement | null>(null);

  function clearOpener() {
    opener.current = null;
  }

  function focusAfterClose(which: ResponsiveAction | 'project') {
    const stored = opener.current;
    opener.current = null;
    requestAnimationFrame(() => {
      const fallback =
        which === 'inspector'
          ? '.transport .inspector-toggle'
          : which === 'project'
            ? '.compact-title-btn'
            : '';
      const byFallback = fallback ? document.querySelector<HTMLElement>(fallback) : null;
      const target =
        stored && stored.isConnected
          ? stored
          : (byFallback ??
            document.querySelector<HTMLElement>(
              which !== 'inspector' && which !== 'project'
                ? `[data-panel-action="${which}"]`
                : '[data-panel-action="inspector"]',
            ) ??
            document.querySelector<HTMLElement>('.responsive-actions button') ??
            document.querySelector<HTMLElement>('.compact-play') ??
            document.querySelector<HTMLElement>('.transport .inspector-toggle'));
      target?.focus({ preventScroll: true });
    });
  }

  function closePanel(which: ResponsiveAction) {
    if (which === 'inspector') {
      editor.setInspectorOpen(false);
      setInspectorExpanded(false);
    } else {
      setPanel((current) => (current === which ? null : current));
    }
    focusAfterClose(which);
  }

  function openPanel(next: ResponsiveAction, trigger: HTMLButtonElement) {
    opener.current = trigger;
    if (next === 'inspector') {
      if (editor.inspectorOpen) return closePanel('inspector');
      setPanel(null);
      setInspectorExpanded(false);
      editor.setInspectorOpen(true);
      return;
    }
    if (panel === next) return closePanel(next);
    setPanel(null);
    editor.setInspectorOpen(false);
    setInspectorExpanded(false);
    setPanel(next);
  }

  function toggleDesktopInspector() {
    setPanel(null);
    setInspectorExpanded(false);
    editor.setInspectorOpen((open) => !open);
  }

  function openProject(trigger: HTMLElement) {
    opener.current = trigger;
    editor.setInspectorOpen(false);
    setInspectorExpanded(false);
    setPanel('project');
  }

  return {
    panel,
    setPanel,
    inspectorExpanded,
    setInspectorExpanded,
    opener,
    clearOpener,
    closePanel,
    openPanel,
    toggleDesktopInspector,
    openProject,
  };
}
