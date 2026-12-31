import { MenuButton, useCommands } from './EditorCommands';
import { ariaShortcut, shortcutHint } from '@/lib/editorCommands';
import { UiIcon } from '../StudioIcons';
import type { CueCommands } from '../hooks/useCueClipboard';
import type { Translate } from '../types';

type Props = { commands: CueCommands; tt: Translate };

function CueActions({ tt }: Pick<Props, 'tt'>) {
  const { mac, enabled, run } = useCommands();
  return (
    <div className="cue-actions">
      {(['cut', 'copy', 'paste', 'duplicate', 'delete'] as const).map((action) => {
        const label = tt('cueEdit.' + action);
        const hint = action === 'paste' ? tt('cueEdit.pasteHint') : label;
        return (
          <button
            key={action}
            type="button"
            className={action === 'delete' ? 'btn danger-soft small' : 'btn subtle small'}
            aria-label={action === 'delete' ? tt('cueEdit.deleteSelected') : label}
            aria-keyshortcuts={ariaShortcut(action)}
            title={hint + ' (' + shortcutHint(action, mac) + ')'}
            disabled={!enabled(action)}
            onClick={() => run(action)}
          >
            <UiIcon name={action === 'delete' ? 'trash' : action} size={17} />
          </button>
        );
      })}
    </div>
  );
}

export default function CueSelectionToolbar({ commands, tt }: Props) {
  const { selected, selecting, toggleSelecting } = commands;
  const { run, enabled } = useCommands();

  const group = selected.size > 1;
  return (
    <div data-cue-actions role="group" aria-label={tt('cueEdit.group')} className="cue-toolbar">
      <button
        type="button"
        className="btn subtle small"
        aria-pressed={selecting}
        title={tt('cueEdit.hint')}
        onClick={toggleSelecting}
      >
        {tt(selecting ? 'cueEdit.done' : 'cueEdit.select')}
      </button>
      {(selected.size > 0 || selecting) && (
        <MenuButton menu="cue" count={selecting || group ? selected.size : undefined} />
      )}
      {group && <CueActions tt={tt} />}
      {(selecting || group) && (
        <>
          <button
            className="cue-clear"
            type="button"
            aria-label={tt('cueEdit.clear')}
            title={tt('cueEdit.clear')}
            disabled={!selected.size}
            onClick={() => run('clear')}
          >
            ×
          </button>
          {selecting && (
            <button
              className="btn subtle small select-all"
              type="button"
              disabled={!enabled('all')}
              onClick={() => run('all')}
            >
              {tt('cueEdit.all')}
            </button>
          )}
        </>
      )}
    </div>
  );
}
