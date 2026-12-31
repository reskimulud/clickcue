import { useEffect, useRef } from 'react';
import type { FixTarget } from '../live/LiveWarnings';
import type { EditorState } from './useEditor';
import type { Mixer } from './useMixer';
import type { Playback } from './usePlayback';
import type { StudioLayoutKind } from './useStudioLayout';
import type { ResponsivePanel } from '../editor/ResponsiveActions';

export function useFixTarget({
  compactChrome,
  layoutKind,
  editor,
  mixer,
  playback,
  panel,
  setPanel,
}: {
  compactChrome: boolean;
  layoutKind: StudioLayoutKind;
  editor: EditorState;
  mixer: Mixer;
  playback: Playback;
  panel: ResponsivePanel | null;
  setPanel: (panel: ResponsivePanel | null) => void;
}): FixTarget {
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    if (playback.mode !== 'editor' || !pendingFocus.current) return;
    const control =
      document.querySelector<HTMLElement>(pendingFocus.current) ??
      document.querySelector<HTMLElement>('.inspector textarea');
    pendingFocus.current = null;
    control?.focus();
    control?.scrollIntoView({ block: 'center' });
  }, [playback.mode, panel]);

  return (selection) => {
    if (selection) {
      setPanel(null);
      editor.setInspectorOpen(true);
      editor.setSelection(selection);
    }
    if (selection?.kind === 'cue') pendingFocus.current = '[data-cue-generate]:enabled';
    else if (selection?.kind === 'reference')
      pendingFocus.current = '.ref-file-actions button:enabled';
    else {
      const muted = mixer.mix.muted.click;
      if (compactChrome && !muted && layoutKind !== 'compact') {
        editor.setInspectorOpen(false);
        setPanel('mixer');
        pendingFocus.current = '.mixer-panel .track-head-click .track-gain';
      } else {
        pendingFocus.current = muted
          ? '.track-head-click .mute-btn'
          : '.track-head-click .track-gain';
      }
    }
    playback.changeMode('editor');
  };
}
