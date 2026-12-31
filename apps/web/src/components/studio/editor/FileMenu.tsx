import { useCommands } from './EditorCommands';
import { ariaShortcut, shortcutHint } from '@/lib/editorCommands';
import { Dropdown } from '../StudioMenu';
import { UiIcon } from '../StudioIcons';
import type { ProjectFiles } from '../hooks/useProjectFiles';
import type { Cues } from '../hooks/useCues';

export default function FileMenu({
  files,
  rendering,
  library,
}: {
  files: ProjectFiles;
  rendering: Cues['rendering'];
  library?: (trigger: HTMLButtonElement) => void;
}) {
  const { tt, mac, enabled, run } = useCommands();
  const { mcueInputRef, newProject, openMcueFile, saveMcue } = files;
  return (
    <>
      <Dropdown
        title={tt('studio.file')}
        tt={tt}
        label={
          <>
            {tt('studio.file')}
            <UiIcon name="chevron" />
          </>
        }
        className="btn subtle small file-menu"
      >
        {(close, button) => (
          <>
            <button
              type="button"
              onClick={() => {
                close();
                newProject();
              }}
            >
              {tt('studio.new-project')}
            </button>
            <button
              type="button"
              onClick={() => {
                close();
                mcueInputRef.current?.click();
              }}
              disabled={rendering !== null}
            >
              {tt('studio.open')} .mcue
            </button>
            <button
              type="button"
              onClick={() => {
                close();
                saveMcue();
              }}
              disabled={rendering !== null}
            >
              {tt('studio.save')}
            </button>
            {library && (
              <button
                type="button"
                onClick={() => {
                  close();
                  library(button);
                }}
              >
                <UiIcon name="waveform" />
                {tt('account.library')}
              </button>
            )}
          </>
        )}
      </Dropdown>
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

      <div className="history-controls">
        {(['undo', 'redo'] as const).map((action) => {
          const undo = action === 'undo';
          const label = tt('project.' + action);
          const keys = shortcutHint(action, mac);
          return (
            <button
              key={action}
              type="button"
              className="btn subtle"
              aria-label={label}
              title={label + ' (' + keys + ')'}
              aria-keyshortcuts={ariaShortcut(action)}
              disabled={!enabled(action)}
              onClick={() => run(action)}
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
    </>
  );
}
