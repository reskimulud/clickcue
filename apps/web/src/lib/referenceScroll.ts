type ScrollList = Pick<HTMLElement, 'scrollTop'>;

// A mirrored scroll fires its own event, sometimes after the user has scrolled further.
// Ignore that echo so it cannot rewind the list under the pointer.
const mirroredTop = new WeakMap<ScrollList, number>();

export function syncReferenceScroll(source: ScrollList, target: ScrollList | null) {
  const top = source.scrollTop;
  const mirrored = mirroredTop.get(source);
  mirroredTop.delete(source);
  if (!target || top === mirrored || top === target.scrollTop) return;

  target.scrollTop = top;
  mirroredTop.set(target, target.scrollTop);
}
