import { useEffect, useSyncExternalStore } from 'react';
import { getLocale, setLocale, type Locale } from '@/lib/i18n';
import { subscribePreferences } from '@/lib/preferences';

export function useLocale() {
  const locale = useSyncExternalStore(subscribePreferences, getLocale, (): Locale => 'en');
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return { locale, changeLocale: setLocale };
}
