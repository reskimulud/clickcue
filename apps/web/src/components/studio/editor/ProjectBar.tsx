import type { HistoryControls } from '../hooks/useHistoryControls';
import type { Song } from '@/lib/types';
import { formatTime } from '@/lib/timeline';
import type { Translate } from '../types';
import InfoTooltip from '../InfoTooltip';
import type { StudioProject } from '../hooks/useProject';
import type { ProjectFiles } from '../hooks/useProjectFiles';
import type { Cues } from '../hooks/useCues';

export default function ProjectBar({
  controls,
  song,
  updateSong,
  files,
  rendering,
  totalDuration,
  tt,
}: {
  controls: HistoryControls;
  song: Song;
  updateSong: StudioProject['updateSong'];
  files: ProjectFiles;
  rendering: Cues['rendering'];
  totalDuration: number;
  tt: Translate;
}) {
  const { mcueInputRef, newProject, openMcueFile, saveMcue } = files;
  return (
    <div className="project-bar">
      <div className="project-heading">
        <label className="field project-title">
          <span>{tt('project.title-label')}</span>
          <input
            value={song.title}
            onChange={(event) => {
              const title = event.target.value;
              updateSong((song) => ({ ...song, title }), 'title');
            }}
            placeholder={tt('project.title-placeholder')}
            maxLength={120}
          />
        </label>
        <div className="history-controls">
          {(['undo', 'redo'] as const).map((action) => {
            const undo = action === 'undo';
            const label = tt('project.' + action);
            const keys = undo ? 'Ctrl+Z / ⌘Z' : 'Ctrl+Shift+Z / ⌘⇧Z';
            return (
              <button
                key={action}
                type="button"
                className="btn subtle"
                aria-label={label}
                title={label + ' (' + keys + ')'}
                aria-keyshortcuts={
                  undo ? 'Control+z Meta+z' : 'Control+Shift+z Meta+Shift+z Control+y'
                }
                disabled={undo ? !controls.canUndo : !controls.canRedo}
                onClick={() => controls.run(action)}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path
                    transform={undo ? undefined : 'translate(24 0) scale(-1 1)'}
                    d="M9 4 4 9l5 5M4 9h10a6 6 0 0 1 0 12h-3"
                  />
                </svg>
              </button>
            );
          })}
        </div>
      </div>
      <div className="project-actions">
        <div className="project-actions-buttons">
          <button type="button" className="btn subtle" onClick={newProject}>
            {tt('studio.new-project')}
          </button>
          <button
            type="button"
            className="btn subtle"
            onClick={() => mcueInputRef.current?.click()}
            disabled={rendering !== null}
          >
            {tt('studio.open')}
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={saveMcue}
            disabled={rendering !== null}
          >
            {tt('studio.save')}
          </button>
          <input
            ref={mcueInputRef}
            type="file"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void openMcueFile(file);
            }}
          />
        </div>
        <div className="song-meta">
          <span>
            {tt(
              'project.sections-count',
              song.sections.length,
              formatTime(totalDuration),
              song.cues.length,
            )}
            <InfoTooltip text={tt('tooltip.output')} label={tt('tooltip.info')} />
          </span>
        </div>
      </div>
    </div>
  );
}
