import { MenuButton, useCommands } from './EditorCommands';
import { ariaShortcut, shortcutHint } from '@/lib/editorCommands';
import type { CueCommands } from '../hooks/useCueClipboard';
import type { Translate } from '../types';

type Props = { commands: CueCommands; tt: Translate };

export function CueActions({ tt, compact = false }: Pick<Props, 'tt'> & { compact?: boolean }) {
  const { mac, enabled, run } = useCommands();
  return (
    <div className="cue-actions">
      {(['cut', 'copy', 'paste', 'duplicate', 'delete'] as const).map((action) => {
        if (compact && action === 'paste') return null;

        const label = tt('cueEdit.' + action);
        const hint = action === 'paste' ? tt('cueEdit.pasteHint') : label;
        return (
          <button
            key={action}
            type="button"
            className={action === 'delete' ? 'btn danger-soft small' : 'btn subtle small'}
            aria-label={action === 'delete' ? tt('cueEdit.deleteSelected') : undefined}
            aria-keyshortcuts={ariaShortcut(action)}
            title={hint + ' (' + shortcutHint(action, mac) + ')'}
            disabled={!enabled(action)}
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
  const { selected, selecting, toggleSelecting } = commands;
  const { run, enabled } = useCommands();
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
        <MenuButton menu="cue" disabled={!selected.size} />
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
      <CueActions tt={tt} />
      {selecting && (
        <div className="cue-selection-hint">
          <button
            className="btn subtle small"
            type="button"
            disabled={!enabled('all')}
            onClick={() => run('all')}
          >
            {tt('cueEdit.all')}
          </button>
          <span>{tt('cueEdit.hint')}</span>
        </div>
      )}
    </div>
  );
}
