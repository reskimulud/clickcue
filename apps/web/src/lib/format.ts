import type { Locale } from './i18n';

export function intlLocale(locale: Locale) {
  return locale === 'id' ? 'id-ID' : 'en-US';
}

export function formatDateTime(value: string | number | Date, locale: Locale, full = false) {
  return new Date(value).toLocaleString(intlLocale(locale), {
    dateStyle: 'medium',
    timeStyle: full ? 'medium' : 'short',
  });
}

export function formatNumber(value: number, locale: Locale) {
  return new Intl.NumberFormat(intlLocale(locale)).format(value);
}

export function formatOffset(value: number, locale: Locale) {
  const normalized = Object.is(value, -0) ? 0 : value;
  return new Intl.NumberFormat(intlLocale(locale), {
    useGrouping: false,
    maximumFractionDigits: 3,
  }).format(normalized);
}

export function parseOffset(value: string): number | null {
  const normalized = value
    .trim()
    .replace(/[\u2212\u2013]/g, '-')
    .replace(',', '.');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}
