import { useLocale } from '@/components/hooks/useLocale';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/format';

export function useText() {
  const { locale, changeLocale } = useLocale();
  const tt = (key: string, ...args: unknown[]) => t(key, locale, ...args);
  const date = (value: string) => formatDateTime(value, locale);
  const fullDate = (value: string) => formatDateTime(value, locale, true);
  return { tt, date, fullDate, locale, changeLocale };
}
