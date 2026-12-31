import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ariaShortcut, shortcutHint, type Menu } from '@/lib/editorCommands';
import { useEditorCommands, type CommandProps } from '../hooks/useEditorCommands';
import { UiIcon } from '../StudioIcons';
import type { Cues } from '../hooks/useCues';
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
  cues,
  ...props
}: CommandProps & { children: ReactNode; cues: Cues }) {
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
              renderAll={cues.renderAllCues}
              canRender={!cues.rendering && !!props.state.project.song.cues.length}
            />
          ),
          document.body,
        )}
    </Context.Provider>
  );
}

export function MenuButton({
  menu,
  count,
  ariaLabel,
}: {
  menu: Menu;
  count?: number;
  ariaLabel?: string;
}) {
  const { tt, open, popup, mac } = useCommands();
  const label = ariaLabel ?? tt('commands.' + menu);
  const selected = count === undefined ? undefined : tt('cueEdit.count', count);
  return (
    <button
      type="button"
      className="editor-icon-btn"
      data-actions={menu}
      aria-label={selected ? selected + ' · ' + label : label}
      title={label + ' (' + shortcutHint('menu', mac) + ')'}
      aria-haspopup="menu"
      aria-expanded={popup?.kind === menu}
      aria-keyshortcuts={ariaShortcut('menu')}
      onClick={(e) => open(menu, e.currentTarget)}
    >
      {menu === 'cue' ? (
        <>
          {!selected ? (
            <span>Cue</span>
          ) : (
            <span aria-live="polite" className="cue-count">
              {selected}
            </span>
          )}
          <UiIcon name="chevron" size={16} />
        </>
      ) : (
        <UiIcon name="more" size={18} />
      )}
    </button>
  );
}
