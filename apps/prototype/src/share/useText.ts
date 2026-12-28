import { useLocale } from '@/components/hooks/useLocale';
import * as messages from './messages';

export type Text = (key: keyof typeof messages.en, ...args: (string | number)[]) => string;

/** The sharing texts and dates in the language that Studio uses. */
export function useText() {
  const { locale, changeLocale } = useLocale();
  const tt: Text = (key, ...args) =>
    // A function keeps `$` in a song title from acting as a pattern.
    args.reduce<string>(
      (text, arg) => text.replace(/%[sd]/, () => String(arg)),
      messages[locale][key],
    );
  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  return { locale, changeLocale, tt, date: (value: string) => format.format(new Date(value)) };
}
