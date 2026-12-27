import type { Selection } from './projectHistory';

export function cueIds(selection: Selection): string[] {
  if (selection?.kind === 'cue') return [selection.id];
  return selection?.kind === 'cues' ? selection.ids : [];
}

export function selectCues(ids: string[], anchor?: string): Selection {
  if (!ids.length) return null;
  if (ids.length === 1) return { kind: 'cue', id: ids[0]! };
  return { kind: 'cues', ids, anchor: anchor && ids.includes(anchor) ? anchor : ids[0]! };
}

export function pickCue(
  order: string[],
  selection: Selection,
  id: string,
  gesture: 'single' | 'toggle' | 'range',
): Selection {
  const target = order.indexOf(id);
  if (target < 0) return selection;
  const selected = cueIds(selection);
  if (gesture === 'toggle') {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    return selectCues(
      order.filter((key) => next.has(key)),
      id,
    );
  }
  const anchor = selection?.kind === 'cues' ? selection.anchor : selected[0];
  if (gesture === 'range' && anchor) {
    const start = order.indexOf(anchor);
    if (start >= 0) {
      return selectCues(order.slice(Math.min(start, target), Math.max(start, target) + 1), anchor);
    }
  }
  return selectCues([id]);
}
