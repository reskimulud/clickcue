import { useCommands } from './EditorCommands';
import { Dropdown } from '../StudioMenu';
import { UiIcon } from '../StudioIcons';
import HistoryButtons from './HistoryButtons';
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
  const { tt } = useCommands();
  const { mcueInputRef, newProject, saveMcue } = files;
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
      <HistoryButtons />
    </>
  );
}
