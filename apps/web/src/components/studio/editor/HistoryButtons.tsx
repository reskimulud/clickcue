import { useCommands } from './EditorCommands';
import { ariaShortcut, shortcutHint } from '@/lib/editorCommands';

export default function HistoryButtons() {
  const { tt, mac, enabled, run } = useCommands();
  return (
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
  );
}
