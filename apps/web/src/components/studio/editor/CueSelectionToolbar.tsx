import type { CueCommands } from '../hooks/useCueClipboard';
import type { Translate } from '../types';

type Props = { commands: CueCommands; tt: Translate };

const shortcuts = { cut: 'x', copy: 'c', paste: 'v', duplicate: 'd', delete: 'Delete' };

export function CueActions({ commands, tt, compact = false }: Props & { compact?: boolean }) {
  const { selected, canPaste, run } = commands;
  return (
    <div className="cue-actions">
      {(['cut', 'copy', 'paste', 'duplicate', 'delete'] as const).map((action) => {
        if (compact && action === 'paste') return null;
        const key = shortcuts[action];
        const label = tt('cueEdit.' + action);
        const hint = action === 'paste' ? tt('cueEdit.pasteHint') : label;
        return (
          <button
            key={action}
            type="button"
            className={action === 'delete' ? 'btn danger-soft small' : 'btn subtle small'}
            aria-label={action === 'delete' ? tt('cueEdit.deleteSelected') : undefined}
            aria-keyshortcuts={
              action === 'delete' ? 'Delete Backspace' : 'Control+' + key + ' Meta+' + key
            }
            title={
              hint + ' (' + (action === 'delete' ? 'Delete' : 'Ctrl/⌘+' + key.toUpperCase()) + ')'
            }
            disabled={action === 'paste' ? !canPaste : !selected.size}
            onClick={() => run(action)}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export default function CueSelectionToolbar({ commands, tt }: Props) {
  const { selected, selecting, run, toggleSelecting } = commands;
  return (
    <div data-cue-actions role="group" aria-label={tt('cueEdit.group')} className="cue-toolbar">
      <div className="cue-selection-status">
        <button
          type="button"
          className="btn subtle small"
          aria-pressed={selecting}
          onClick={toggleSelecting}
        >
          {tt(selecting ? 'cueEdit.done' : 'cueEdit.select')}
        </button>
        <span aria-live="polite">{tt('cueEdit.count', selected.size)}</span>
        <button
          type="button"
          className="cue-clear"
          aria-label={tt('cueEdit.clear')}
          title={tt('cueEdit.clear')}
          disabled={!selected.size}
          onClick={() => run('clear')}
        >
          ×
        </button>
      </div>
      <CueActions commands={commands} tt={tt} />
      {selecting && (
        <div className="cue-selection-hint">
          <button className="btn subtle small" type="button" onClick={() => run('all')}>
            {tt('cueEdit.all')}
          </button>
          <span>{tt('cueEdit.hint')}</span>
        </div>
      )}
    </div>
  );
}
