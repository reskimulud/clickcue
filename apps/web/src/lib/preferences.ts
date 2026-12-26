// Keep user choices for this tab if the browser blocks local storage.
const temporary = new Map<string, string>();

export function readPreference(key: string): string | null {
  if (typeof window === 'undefined') return null;
  if (temporary.has(key)) return temporary.get(key)!;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function savePreference(key: string, value: string) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
    temporary.delete(key);
  } catch {
    temporary.set(key, value);
  }
  // Native storage events only reach other tabs.
  window.dispatchEvent(new Event('clickcue:preference'));
}

export function subscribePreferences(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener('clickcue:preference', listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener('clickcue:preference', listener);
  };
}
