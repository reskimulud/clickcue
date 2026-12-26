import { useMemo, useSyncExternalStore } from 'react';
import { readPreference, savePreference, subscribePreferences } from '@/lib/preferences';
import { progressKey, readProgress } from '@/content/tutorial/progress';

export function useReadingProgress() {
  const raw = useSyncExternalStore(
    subscribePreferences,
    () => readPreference(progressKey),
    () => null,
  );
  const read = useMemo(() => readProgress(raw), [raw]);
  function toggleRead(key: string) {
    const next = read.includes(key) ? read.filter((k) => k !== key) : [...read, key];
    savePreference(progressKey, JSON.stringify(next));
  }
  return { read, toggleRead };
}
