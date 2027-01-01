import type { ReactNode } from 'react';
import { rangeFill } from '../controls';
import { usePanelEscape } from '../hooks/usePanelEscape';
import type { CueCommands } from '../hooks/useCueClipboard';
import type { Cues } from '../hooks/useCues';
import type { EditorState } from '../hooks/useEditor';
import type { Playback } from '../hooks/usePlayback';
import type { StudioLayoutKind } from '../hooks/useStudioLayout';
import type { Song } from '@/lib/types';
import type { Timeline } from '@/lib/timeline';
import type { Translate } from '../types';
import { useCommands } from './EditorCommands';
import RehearsalControls from './RehearsalControls';
import { ZOOM_MAX, ZOOM_MIN } from './zoom';

function ToolSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="tool-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export default function ToolsPanel({
  layout,
  song,
  timeline,
  editor,
  playback,
  cues,
  commands,
  tt,
  close,
}: {
  layout: StudioLayoutKind;
  song: Song;
  timeline: Timeline;
  editor: EditorState;
  playback: Playback;
  cues: Cues;
  commands: CueCommands;
  tt: Translate;
  close: () => void;
}) {
  const { run, enabled } = useCommands();
  const { pxPerSecond, setPxPerSecond } = editor;
  usePanelEscape(true, playback.playing, close);
  function act(action: () => void) {
    close();
    action();
  }
  return (
    <section className="studio-panel tools-panel" aria-label={tt('studio.tools')} tabIndex={-1}>
      <header className="studio-panel-head">
        <h2>{tt('studio.tools')}</h2>
        <div className="studio-panel-actions">
          <button type="button" className="btn subtle small panel-close" onClick={close}>
            {tt('commands.close')}
          </button>
        </div>
      </header>
      <div className="studio-panel-scroll">
        <ToolSection title={tt('studio.tool-view')}>
          <label className="tools-zoom">
            <span>{tt('transport.zoom')}</span>
            <input
              type="range"
              min={ZOOM_MIN}
              max={ZOOM_MAX}
              step={4}
              value={pxPerSecond}
              style={rangeFill(pxPerSecond, ZOOM_MIN, ZOOM_MAX)}
              onChange={(event) => setPxPerSecond(Number(event.target.value))}
              aria-label={tt('aria.zoom')}
            />
          </label>
        </ToolSection>

        {layout !== 'tablet' && (
          <ToolSection title={tt('studio.tool-rehearsal')}>
            <RehearsalControls playback={playback} duration={timeline.duration} />
          </ToolSection>
        )}

        <ToolSection title={tt('studio.tool-cue')}>
          <div className="tools-cue-actions">
            <button
              type="button"
              className="btn subtle small"
              aria-pressed={commands.selecting}
              onClick={() => act(commands.toggleSelecting)}
            >
              {tt(commands.selecting ? 'cueEdit.done' : 'cueEdit.select')}
            </button>
            <button
              type="button"
              className="btn subtle small"
              disabled={!enabled('all')}
              onClick={() => act(() => run('all'))}
            >
              {tt('cueEdit.all')}
            </button>
            {commands.canPaste && (
              <button
                type="button"
                className="btn subtle small"
                disabled={!enabled('paste')}
                onClick={() => act(() => run('paste'))}
              >
                {tt('cueEdit.pasteHint')}
              </button>
            )}
            <button
              type="button"
              className="btn subtle small"
              disabled={!!cues.rendering || !song.cues.length}
              onClick={() => act(cues.renderAllCues)}
            >
              {tt('transport.render-all')}
            </button>
          </div>
        </ToolSection>
      </div>
    </section>
  );
}
