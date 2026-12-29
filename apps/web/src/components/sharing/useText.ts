import { useLocale } from '@/components/hooks/useLocale';
import { t } from '@/lib/i18n';

export function useText() {
  const { locale, changeLocale } = useLocale();
  const tt = (key: string, ...args: unknown[]) => t(key, locale, ...args);
  const date = (value: string) =>
    new Date(value).toLocaleString(locale === 'id' ? 'id-ID' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'medium',
    });
  return { tt, date, locale, changeLocale };
}
