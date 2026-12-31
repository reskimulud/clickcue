import RehearsalControls from './RehearsalControls';
import { ZOOM_MAX, ZOOM_MIN } from './zoom';
import { MenuButton, useCommands } from './EditorCommands';
import type { Song } from '@/lib/types';
import { formatTime, type Timeline } from '@/lib/timeline';
import type { Translate } from '../types';
import { rangeFill } from '../controls';
import { UiIcon } from '../StudioIcons';
import FileMenu from './FileMenu';
import CueSelectionToolbar from './CueSelectionToolbar';
import type { EditorState } from '../hooks/useEditor';
import type { ProjectFiles } from '../hooks/useProjectFiles';
import type { CueCommands } from '../hooks/useCueClipboard';
import type { StudioEntries } from '../account/AccountControls';
import type { Cues } from '../hooks/useCues';
import type { Playback } from '../hooks/usePlayback';

export default function Transport({
  song,
  playback,
  cues,
  timeline,
  editor,
  commands,
  files,
  library,
  tt,
  onInspectorToggle,
}: {
  song: Song;
  playback: Playback;
  cues: Cues;
  timeline: Timeline;
  editor: EditorState;
  commands: CueCommands;
  files: ProjectFiles;
  library: StudioEntries['library'];
  tt: Translate;
  onInspectorToggle?: () => void;
}) {
  const { run, enabled } = useCommands();
  const { playhead, playing, toggleEditorPlayback } = playback;
  const { rendering } = cues;
  const { pxPerSecond, setPxPerSecond, inspectorOpen, setInspectorOpen } = editor;
  const selection = commands.selecting || commands.selected.size > 1;
  const status =
    playback.status === 'starting'
      ? tt('playback.starting')
      : playback.clickOnly
        ? tt('playback.click-active')
        : null;

  return (
    <div className="transport" data-selecting={selection}>
      <button
        type="button"
        className="btn subtle inspector-toggle"
        title={tt('inspector.title')}
        aria-label={tt('aria.project-inspector')}
        aria-expanded={inspectorOpen}
        aria-controls="inspector"
        onClick={() => (onInspectorToggle ? onInspectorToggle() : setInspectorOpen(!inspectorOpen))}
      >
        <UiIcon name="inspector" size={20} />
      </button>
      <FileMenu {...{ files, rendering, library }} />
      <div className="playback-controls">
        <button
          type="button"
          className="btn primary"
          aria-label={tt(playing ? 'transport.stop' : 'transport.play')}
          onClick={toggleEditorPlayback}
          disabled={!playing && (song.sections.length === 0 || rendering !== null)}
        >
          {playing ? (
            <>
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                aria-hidden="true"
                fill="currentColor"
              >
                <rect x="7" y="7" width="10" height="10" rx="2" />
              </svg>
              <span>{tt('transport.stop')}</span>
            </>
          ) : (
            <>
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                aria-hidden="true"
                fill="currentColor"
              >
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
              <span>{tt('transport.play')}</span>
            </>
          )}
        </button>
        <span className="transport-time" aria-live="off">
          {formatTime(playhead)} / {formatTime(timeline.duration)}
        </span>
        <span className="transport-status" aria-live="polite">
          {rendering ? tt('transport.rendering', rendering.done, rendering.total) : status}
        </span>
      </div>
      <RehearsalControls playback={playback} duration={timeline.duration} />
      {!selection && (
        <div className="creation">
          <button
            type="button"
            className="btn subtle small"
            onClick={() => run('addSection')}
            disabled={!enabled('addSection')}
          >
            {tt('transport.add-section')}
          </button>
          <button
            type="button"
            className="btn subtle small"
            aria-label={tt('transport.add-cue')}
            title={tt('transport.add-cue')}
            onClick={() => run('addCue')}
            disabled={!enabled('addCue')}
          >
            + Cue
          </button>
        </div>
      )}
      {(song.cues.length > 0 || commands.selecting) && (
        <CueSelectionToolbar commands={commands} tt={tt} />
      )}
      <label className="zoom-control">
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
      <MenuButton menu="timeline" />
    </div>
  );
}
