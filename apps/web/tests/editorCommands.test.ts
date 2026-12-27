import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ariaShortcut,
  editorShortcut,
  menuIndex,
  menus,
  shortcutHint,
} from '../src/lib/editorCommands';

function key(key: string, overrides: Partial<KeyboardEvent> = {}) {
  return editorShortcut({
    key,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    isComposing: false,
    defaultPrevented: false,
    ...overrides,
  });
}

test('editor recognizes primary modifiers and platform-specific redo', () => {
  for (const mod of [{ metaKey: true }, { ctrlKey: true }]) {
    for (const [letter, action] of Object.entries({
      z: 'undo',
      x: 'cut',
      c: 'copy',
      v: 'paste',
      d: 'duplicate',
      a: 'all',
    })) {
      assert.equal(key(letter, mod), action);
    }
    assert.equal(key('Z', { ...mod, shiftKey: true }), 'redo');
    assert.equal(key('D', { ...mod, shiftKey: true }), undefined);
  }
  assert.equal(key('y', { ctrlKey: true }), 'redo');
  assert.equal(key('y', { metaKey: true }), undefined);
  assert.equal(shortcutHint('copy', true), '⌘C');
  assert.equal(shortcutHint('redo', false), 'Ctrl+Shift+Z / Ctrl+Y');
  assert.equal(shortcutHint('redo', true), '⌘⇧Z');
  assert.equal(shortcutHint('delete', false), 'Delete / Backspace');
  assert.equal(shortcutHint('menu', true), '⇧F10');
  assert.equal(shortcutHint('menu', false), 'Shift+F10 / Menu');
  assert.equal(shortcutHint('help', false), '?');
  assert.equal(shortcutHint('clear', true), 'Esc');
  assert.equal(shortcutHint('up', false), '');
});
test('editor leaves composition, handled events and transport keys alone', () => {
  for (const flag of [
    { isComposing: true },
    { defaultPrevented: true },
    { altKey: true },
    { metaKey: true },
  ]) {
    assert.equal(key('x', { ctrlKey: true, ...flag }), undefined);
  }
  for (const k of [' ', 'ArrowRight', 'ArrowLeft', 'n', 'p', 'F10'])
    assert.equal(key(k), undefined);
  assert.equal(key('?', { shiftKey: true }), 'help');
  assert.equal(key('F10', { shiftKey: true }), 'menu');
  assert.equal(key('ContextMenu'), 'menu');
  assert.equal(key('Escape'), 'clear');
  assert.equal(key('Delete'), 'delete');
  assert.equal(key('Backspace'), 'delete');
});
test('arrow keys wrap in every menu including disabled items', () => {
  for (const items of Object.values(menus)) {
    const n = items.length;
    assert.equal(menuIndex('ArrowUp', 0, n), n - 1);
    assert.equal(menuIndex('ArrowDown', n - 1, n), 0);
    assert.equal(menuIndex('Home', 1, n), 0);
    assert.equal(menuIndex('End', 1, n), n - 1);
    assert.equal(menuIndex('Tab', 0, n), null);
  }
});

test('screen reader shortcuts agree with the bindings', () => {
  assert.equal(ariaShortcut('copy'), 'Control+c Meta+c');
  assert.equal(ariaShortcut('redo'), 'Control+Shift+z Meta+Shift+z Control+y');
  assert.equal(ariaShortcut('delete'), 'Delete Backspace');
  assert.equal(ariaShortcut('clear'), 'Escape');
  assert.equal(ariaShortcut('help'), '?');
  assert.equal(ariaShortcut('menu'), 'Shift+F10 ContextMenu');
  assert.equal(ariaShortcut('up'), undefined);
});
