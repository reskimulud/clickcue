import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ariaShortcut, shortcutHint, type Menu } from '@/lib/editorCommands';
import { useEditorCommands, type CommandProps } from '../hooks/useEditorCommands';
import { UiIcon } from '../StudioIcons';
import ContextMenu from './ContextMenu';
import ShortcutHelp from './ShortcutHelp';

const Context = createContext<ReturnType<typeof useEditorCommands> | null>(null);
export function useCommands() {
  const value = useContext(Context);
  if (!value) throw new Error('Editor commands require an editor');
  return value;
}

export default function EditorCommands({
  children,
  ...props
}: CommandProps & { children: ReactNode }) {
  const value = useEditorCommands(props);
  const { popup, close, tt, mac } = value;
  const { history } = props.state;
  return (
    <Context.Provider value={value}>
      <div
        className="editor"
        onContextMenu={value.onContextMenu}
        onPointerDownCapture={history.onPointerDownCapture}
        onBlurCapture={history.finishTyping}
        onKeyDownCapture={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) history.finishTyping();
        }}
      >
        {children}
      </div>
      {popup &&
        createPortal(
          popup.kind === 'help' ? (
            <ShortcutHelp close={close} tt={tt} mac={mac} />
          ) : (
            <ContextMenu
              menu={popup.kind}
              point={popup}
              close={close}
              tt={tt}
              mac={mac}
              run={value.run}
              enabled={value.enabled}
            />
          ),
          document.body,
        )}
    </Context.Provider>
  );
}

export function MenuButton({ menu, disabled = false }: { menu: Menu; disabled?: boolean }) {
  const { tt, open, popup, mac } = useCommands();
  const label = tt('commands.' + menu);
  return (
    <button
      type="button"
      className="editor-icon-btn"
      data-actions={menu}
      aria-label={label}
      title={label + ' (' + shortcutHint('menu', mac) + ')'}
      aria-haspopup="menu"
      aria-expanded={popup?.kind === menu}
      aria-keyshortcuts={ariaShortcut('menu')}
      disabled={disabled}
      onClick={(e) => open(menu, e.currentTarget)}
    >
      <UiIcon name="more" size={15} />
    </button>
  );
}

export function HelpButton() {
  const { tt, open } = useCommands();
  const label = tt('commands.help');
  return (
    <button
      type="button"
      className="btn subtle"
      data-actions="help"
      aria-label={label}
      title={label + ' (?)'}
      aria-keyshortcuts={ariaShortcut('help')}
      aria-haspopup="dialog"
      onClick={(e) => open('help', e.currentTarget)}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      >
        <rect x="2" y="5" width="20" height="14" rx="3" />
        <path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M9 15h6" />
      </svg>
    </button>
  );
}
