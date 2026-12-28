import { useLocale } from '@/components/hooks/useLocale';

export type Text<Key extends string> = (key: Key, ...args: (string | number)[]) => string;

/** Texts and dates in the language that Studio uses. */
export function useCatalog<Key extends string>(messages: Record<'en' | 'id', Record<Key, string>>) {
  const { locale, changeLocale } = useLocale();
  const tt: Text<Key> = (key, ...args) =>
    // A function keeps `$` in a song title from acting as a pattern.
    args.reduce<string>(
      (text, arg) => text.replace(/%[sd]/, () => String(arg)),
      messages[locale][key],
    );
  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  return {
    locale,
    changeLocale,
    tt,
    date: (value: string) => format.format(new Date(value)),
    number: (value: number) => value.toLocaleString(locale),
  };
}
