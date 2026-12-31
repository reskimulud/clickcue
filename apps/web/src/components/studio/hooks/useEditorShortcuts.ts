import { useEffect, useEffectEvent } from 'react';
import { editorShortcut, type Shortcut } from '@/lib/editorCommands';

const fields = 'textarea,select,input:not([type="range"]),[role="textbox"]';
export function editingText(target: HTMLElement) {
  return target.isContentEditable || !!target.closest(fields);
}

function shortcutFor(event: KeyboardEvent, target: HTMLElement) {
  const key = editorShortcut(event);
  if (!key || editingText(target)) return;
  if (key === 'undo' || key === 'redo') return key;
  if (target.closest('input')) return;
  if (key === 'help') return key;
  if (target.closest('.studio-header')) return;
  if (key === 'menu') return target.closest('.editor') ? key : undefined;
  if (target !== document.body && !target.closest('.editor')) return;
  if (key === 'all' && !target.closest('[data-cue-actions],.cue-lane')) return;
  if ((event.ctrlKey || event.metaKey) && !window.getSelection()?.isCollapsed) return;
  return key;
}

export function useEditorShortcuts(
  blocked: boolean,
  handle: (key: Shortcut, target: HTMLElement, repeat: boolean) => boolean,
) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (blocked || !(event.target instanceof HTMLElement)) return;
    const key = shortcutFor(event, event.target);
    if (!key || document.querySelector('dialog[open],[aria-modal="true"]')) return;
    if (handle(key, event.target, event.repeat)) event.preventDefault();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);
}
