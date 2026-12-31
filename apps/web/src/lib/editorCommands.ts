export const commandLabels = {
  undo: 'project.undo',
  redo: 'project.redo',
  addSection: 'transport.add-section',
  addCue: 'transport.add-cue',
  cut: 'cueEdit.cut',
  copy: 'cueEdit.copy',
  paste: 'cueEdit.pasteHint',
  duplicate: 'cueEdit.duplicate',
  delete: 'cueEdit.deleteSelected',
  all: 'cueEdit.all',
  clear: 'cueEdit.clear',
  duplicateSection: 'inspector.copy-section',
  up: 'commands.up',
  down: 'commands.down',
  loopSection: 'rehearsal.section',
  deleteSection: 'inspector.delete-section',
  help: 'commands.help',
};
export type Command = keyof typeof commandLabels;
export const menus = {
  timeline: ['addSection', 'addCue', 'paste', 'all', 'undo', 'redo', 'help'],
  cue: ['cut', 'copy', 'paste', 'duplicate', 'all', 'clear', 'delete'],
  section: ['duplicateSection', 'up', 'down', 'loopSection', 'deleteSection'],
  more: ['duplicate', 'all', 'clear'],
} as const satisfies Record<string, readonly Command[]>;
export type Menu = keyof typeof menus;

const modified = { z: 'undo', x: 'cut', c: 'copy', v: 'paste', d: 'duplicate', a: 'all' } as const;
export type Shortcut = Command | 'menu';
function shortcutLetter(id: Shortcut) {
  return Object.entries(modified).find(([, command]) => command === id)?.[0];
}

export function ariaShortcut(id: Shortcut) {
  const key = shortcutLetter(id);
  if (key) return 'Control+' + key + ' Meta+' + key;
  switch (id) {
    case 'redo':
      return 'Control+Shift+z Meta+Shift+z Control+y';
    case 'delete':
      return 'Delete Backspace';
    case 'clear':
      return 'Escape';
    case 'menu':
      return 'Shift+F10 ContextMenu';
    case 'help':
      return '?';
  }
}

export function shortcutHint(id: Shortcut, mac: boolean): string {
  const mod = mac ? '⌘' : 'Ctrl+';
  const letter = shortcutLetter(id);
  if (letter) return mod + letter.toUpperCase();
  switch (id) {
    case 'redo':
      return mac ? '⌘⇧Z' : 'Ctrl+Shift+Z / Ctrl+Y';
    case 'delete':
      return mac ? '⌫ / ⌦' : 'Delete / Backspace';
    case 'clear':
      return 'Esc';
    case 'menu':
      return mac ? '⇧F10' : 'Shift+F10 / Menu';
    case 'help':
      return '?';
    default:
      return '';
  }
}

type Keys = Pick<
  KeyboardEvent,
  'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'isComposing' | 'defaultPrevented'
>;
export function editorShortcut(e: Keys): Shortcut | undefined {
  if (e.defaultPrevented || e.isComposing || e.altKey || (e.ctrlKey && e.metaKey)) return;
  const key = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (e.shiftKey) return key === 'z' ? 'redo' : undefined;
    if (key === 'y' && e.ctrlKey) return 'redo';
    if (Object.hasOwn(modified, key)) return modified[key as keyof typeof modified];
    return;
  }
  if (key === '?') return 'help';
  if (e.shiftKey) return key === 'f10' ? 'menu' : undefined;
  if (key === 'contextmenu') return 'menu';
  if (key === 'escape') return 'clear';
  if (key === 'delete' || key === 'backspace') return 'delete';
}

export function menuIndex(key: string, current: number, count: number) {
  switch (key) {
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    case 'ArrowDown':
      return (current + 1) % count;
    case 'ArrowUp':
      return (current + count - 1) % count;
    default:
      return null;
  }
}
