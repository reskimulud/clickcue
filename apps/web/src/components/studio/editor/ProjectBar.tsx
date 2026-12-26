import { useRef } from 'react';
import type { Song } from '@/lib/types';
import { formatTime } from '@/lib/timeline';
import type { Translate } from '../types';
import InfoTooltip from '../InfoTooltip';
import type { StudioProject } from '../hooks/useProject';
import type { ProjectFiles } from '../hooks/useProjectFiles';
import type { Cues } from '../hooks/useCues';

export default function ProjectBar({
  song,
  updateSong,
  files,
  rendering,
  totalDuration,
  tt,
}: {
  song: Song;
  updateSong: StudioProject['updateSong'];
  files: ProjectFiles;
  rendering: Cues['rendering'];
  totalDuration: number;
  tt: Translate;
}) {
  const mcueInputRef = useRef<HTMLInputElement | null>(null);
  const { newProject, openMcueFile, saveMcue } = files;
  return (
    <div className="project-bar">
      <label className="field project-title">
        <span>{tt('project.title-label')}</span>
        <input
          value={song.title}
          onChange={(event) => updateSong((song) => ({ ...song, title: event.target.value }))}
          placeholder={tt('project.title-placeholder')}
          maxLength={120}
        />
      </label>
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
