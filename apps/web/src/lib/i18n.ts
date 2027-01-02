import * as drafts from '../content/i18n/drafts';
import * as assistants from '../content/i18n/assistants';
import * as sharing from '../content/i18n/sharing';
import * as account from '../content/i18n/account';
import * as accountSettings from '../content/i18n/accountSettings';
import * as midi from '../content/i18n/midi';
import * as rehearsal from '../content/i18n/rehearsal';
import * as editorCommands from '../content/i18n/editorCommands';
import * as cueEditing from '../content/i18n/cueEditing';
import * as preflight from '../content/i18n/preflight';
import * as shared from '../content/i18n/shared';
import * as landing from '../content/i18n/landing';
import * as studio from '../content/i18n/studio';
import * as inspector from '../content/i18n/inspector';
import * as tutorial from '../content/i18n/tutorial';
import * as responsive from '../content/i18n/responsive';
import { readPreference, savePreference } from './preferences';

export type Locale = 'en' | 'id';

export const LOCALES: Locale[] = ['en', 'id'];

const LOCALE_STORAGE_KEY = 'locale';

const LANGUAGE_NAMES: Record<Locale, string> = {
  en: 'English',
  id: 'Bahasa Indonesia',
};

export const translations = {
  en: {
    ...account.en,
    ...accountSettings.en,
    ...sharing.en,
    ...assistants.en,
    ...drafts.en,
    ...preflight.en,
    ...midi.en,
    ...cueEditing.en,
    ...editorCommands.en,
    ...rehearsal.en,
    ...shared.en,
    ...landing.en,
    ...studio.en,
    ...inspector.en,
    ...tutorial.en,
    ...responsive.en,
  },
  id: {
    ...account.id,
    ...accountSettings.id,
    ...sharing.id,
    ...assistants.id,
    ...drafts.id,
    ...preflight.id,
    ...midi.id,
    ...cueEditing.id,
    ...editorCommands.id,
    ...rehearsal.id,
    ...shared.id,
    ...landing.id,
    ...studio.id,
    ...inspector.id,
    ...tutorial.id,
    ...responsive.id,
  },
};
export type MessageKey = keyof typeof translations.en;

export function getLocale(): Locale {
  const stored = readPreference(LOCALE_STORAGE_KEY);
  if (stored && LOCALES.includes(stored as Locale)) return stored as Locale;
  return typeof window !== 'undefined' && navigator.language?.toLowerCase().startsWith('id')
    ? 'id'
    : 'en';
}

export function setLocale(locale: Locale) {
  savePreference(LOCALE_STORAGE_KEY, locale);
}

export function getLanguageName(locale: Locale): string {
  return LANGUAGE_NAMES[locale];
}

/** Translate a dot-notation key with printf-style %s / %d replacements. */
export function t(key: string, locale: Locale, ...args: unknown[]): string {
  if (!Object.hasOwn(translations.en, key)) return key;
  const dict: Record<string, string> = translations[locale] ?? translations.en;
  const text = dict[key] ?? translations.en[key as MessageKey] ?? key;

  let index = 0;
  return text.replace(/%[sd%]/g, (token) => {
    if (token === '%%') return '%';
    return index < args.length ? String(args[index++]) : token;
  });
}
