import { useEffect, useEffectEvent } from 'react';
import StudioSheet from '../StudioSheet';
import SongTitleInput from '../SongTitleInput';
import { UiIcon } from '../StudioIcons';
import type { StudioProjectEntry } from '../account/AccountControls';
import type { ProjectFiles } from '../hooks/useProjectFiles';
import type { StudioProject } from '../hooks/useProject';
import type { Translate } from '../types';
import { formatTime } from '@/lib/timeline';

export default function ProjectSheet({
  state,
  duration,
  files,
  locked,
  project,
  tt,
  close,
}: {
  state: StudioProject;
  duration: number;
  files: ProjectFiles;
  locked: boolean;
  project?: StudioProjectEntry;
  tt: Translate;
  close: () => void;
}) {
  const { song } = state.project;
  const check = useEffectEvent(() => project?.check?.());
  const dismiss = useEffectEvent(() => project?.dismiss?.());
  useEffect(() => {
    check();
    return () => dismiss();
  }, []);

  function origin(button: HTMLButtonElement) {
    const title = document.querySelector<HTMLButtonElement>('.compact-title-btn');
    return title?.isConnected ? title : button;
  }
  function fileAction(act: () => void) {
    close();
    act();
  }
  return (
    <StudioSheet title={tt('studio.project')} tt={tt} close={close} className="project-sheet">
      <div className="project-title-field">
        <span className="eyebrow">{tt('project.sheet-title')}</span>
        <SongTitleInput
          state={state}
          label={tt('project.title-label')}
          placeholder={tt('project.title-placeholder')}
        />
        <p className="project-summary">
          {tt(
            'project.sections-count',
            song.sections.length,
            formatTime(duration),
            song.cues.length,
          )}
        </p>
        {project?.message ? (
          <p
            className="project-sync-detail"
            data-sync={project.status}
            role="status"
            aria-label={tt('studio.sync-detail')}
          >
            <UiIcon
              name={
                project.status === 'synced'
                  ? 'check'
                  : project.status === 'waiting'
                    ? 'stopwatch'
                    : 'info'
              }
              size={16}
            />
            <span>{project.message}</span>
          </p>
        ) : project ? null : (
          <p className="project-sync-detail">
            <UiIcon name="info" size={16} />
            <span>{tt('studio.local-only')}</span>
          </p>
        )}
        {project?.retry && (
          <button type="button" className="btn subtle small" onClick={project.retry}>
            {tt('account.retry')}
          </button>
        )}
      </div>

      <div className="sheet-action-group" role="group" aria-label={tt('studio.file')}>
        <button type="button" className="btn subtle" onClick={() => fileAction(files.newProject)}>
          {tt('studio.new-project')}
        </button>
        <button
          type="button"
          className="btn subtle"
          disabled={locked}
          onClick={() => fileAction(() => files.mcueInputRef.current?.click())}
        >
          {tt('studio.open')} .mcue
        </button>
        <button
          type="button"
          className="btn subtle"
          disabled={locked}
          onClick={() => fileAction(files.saveMcue)}
        >
          {tt('studio.save')}
        </button>
        {project?.library && (
          <button
            type="button"
            className="btn subtle"
            onClick={(event) => {
              const button = origin(event.currentTarget);
              close();
              project.library?.(button);
            }}
          >
            <UiIcon name="waveform" size={16} />
            {tt('account.library')}
          </button>
        )}
      </div>

      {(project?.manage || project?.history || project?.share || project?.drafts) && (
        <div className="sheet-action-group project-cloud-actions">
          {project.manage && (
            <button
              type="button"
              className="btn subtle"
              onClick={(event) => {
                const button = origin(event.currentTarget);
                close();
                project.manage?.(button);
              }}
            >
              <UiIcon name="swap" size={16} />
              {tt(
                project.status === 'off' || project.status === 'setupFailed'
                  ? 'sync.enable'
                  : 'sync.manage',
              )}
            </button>
          )}
          {project.history && (
            <button
              type="button"
              className="btn subtle"
              onClick={(event) => {
                const button = origin(event.currentTarget);
                close();
                project.history?.(button);
              }}
            >
              <UiIcon name="stopwatch" size={16} />
              {tt('cloud.history')}
            </button>
          )}
          {project.share}
          {project.drafts}
        </div>
      )}
    </StudioSheet>
  );
}
