import { useLayoutEffect, useRef } from 'react';
import { commandLabels, shortcutHint, type Command } from '@/lib/editorCommands';
import type { Translate } from '../types';

export default function ShortcutHelp({
  close,
  tt,
  mac,
}: {
  close: () => void;
  tt: Translate;
  mac: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const row = (label: string, hint: string) => (
    <div key={label}>
      <dt>{tt(label)}</dt>
      <dd>
        <kbd>{hint}</kbd>
      </dd>
    </div>
  );
  const command = (id: Command) => row(commandLabels[id], shortcutHint(id, mac));
  return (
    <dialog
      ref={ref}
      className="shortcut-help"
      aria-labelledby="shortcut-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="command-body">
        <header>
          <h2 id="shortcut-title">{tt('commands.help')}</h2>
          <button
            type="button"
            className="command-close"
            aria-label={tt('commands.close')}
            onClick={close}
          >
            ×
          </button>
        </header>
        <p>{tt('commands.open')}</p>
        <h3>{tt('commands.editor')}</h3>
        <dl>
          {command('undo')}
          {command('redo')}
          {command('help')}
        </dl>
        <h3>{tt('commands.cues')}</h3>
        <dl>
          {command('cut')}
          {command('copy')}
          {command('paste')}
          {command('duplicate')}
          {command('all')}
          {command('delete')}
          {command('clear')}
        </dl>
        <p>{tt('commands.focus')}</p>
        <h3>{tt('commands.navigation')}</h3>
        <dl>
          {row('commands.menu', shortcutHint('menu', mac))}
          {row('commands.navigation', '↑ ↓ / Home / End')}
          {row('commands.choose', 'Enter / Space')}
          {row('commands.dismiss', 'Esc')}
          {row('commands.next', 'Tab')}
        </dl>
        <h3>{tt('commands.live')}</h3>
        <dl>
          {row('commands.toggle', 'Space')}
          {row('live.previous', '← / P')}
          {row('live.next', '→ / N')}
          {row('transport.stop', 'Esc')}
        </dl>
      </div>
    </dialog>
  );
}
