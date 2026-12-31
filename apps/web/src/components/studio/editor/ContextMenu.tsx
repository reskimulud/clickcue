import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import {
  ariaShortcut,
  commandLabels,
  menuIndex,
  menus,
  shortcutHint,
  type Command,
  type Menu,
} from '@/lib/editorCommands';
import type { Translate } from '../types';

type Props = {
  menu: Menu;
  renderAll: () => void;
  canRender: boolean;
  point: { x: number; y: number };
  close: () => void;
  tt: Translate;
  mac: boolean;
  run: (command: Command) => void;
  enabled: (command: Command) => boolean;
};

export default function ContextMenu({
  menu,
  point,
  close,
  tt,
  mac,
  run,
  enabled,
  renderAll,
  canRender,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = tt('commands.' + menu);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    function place() {
      const x = Math.min(point.x, window.innerWidth - dialog.offsetWidth - 8);
      const y = Math.min(point.y, window.innerHeight - dialog.offsetHeight - 8);
      dialog.style.setProperty('--menu-x', Math.max(8, x) + 'px');
      dialog.style.setProperty('--menu-y', Math.max(8, y) + 'px');
    }
    place();
    dialog.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('resize', place);
      dialog.close();
    };
  }, [point]);

  function navigate(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Tab') {
      // Return focus synchronously so the browser tabs from the opener.
      event.currentTarget.close();
      close();
      return;
    }
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    );
    const next = menuIndex(
      event.key,
      items.findIndex((item) => item === event.target),
      items.length,
    );
    if (next === null) return;
    event.preventDefault();
    items[next]?.focus();
  }

  return (
    <dialog
      className="command-menu"
      ref={ref}
      aria-label={label}
      onCancel={close}
      onKeyDown={navigate}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="command-body">
        <header>
          <strong>{label}</strong>
          <button
            type="button"
            className="command-close"
            aria-label={tt('commands.close')}
            onClick={close}
          >
            ×
          </button>
        </header>
        <div role="menu" aria-label={label}>
          {menus[menu].map((id) => {
            const hint = shortcutHint(id, mac);
            const available = enabled(id);
            return (
              <button
                type="button"
                role="menuitem"
                key={id}
                tabIndex={-1}
                aria-disabled={!available}
                aria-keyshortcuts={ariaShortcut(id)}
                className={id === 'delete' || id === 'deleteSection' ? 'destructive' : undefined}
                onClick={() => {
                  if (available) run(id);
                }}
              >
                <span>{tt(commandLabels[id])}</span>
                {hint && <kbd aria-hidden="true">{hint}</kbd>}
              </button>
            );
          })}
          {menu === 'timeline' && (
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={!canRender}
              onClick={() => {
                if (canRender) {
                  close();
                  renderAll();
                }
              }}
            >
              {tt('transport.render-all')}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
