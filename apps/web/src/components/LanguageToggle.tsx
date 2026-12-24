'use client';

import { LOCALES, getLanguageName, type Locale } from '@/lib/i18n';

export default function LanguageToggle({
  locale,
  onChange,
  label,
}: {
  locale: Locale;
  onChange: (next: Locale) => void;
  label: string;
}) {
  return (
    <label className="lang-toggle">
      <span>{label}</span>
      <select
        value={locale}
        onChange={(event) => onChange(event.target.value as Locale)}
        aria-label={label}
      >
        {LOCALES.map((code) => (
          <option key={code} value={code}>
            {getLanguageName(code)}
          </option>
        ))}
      </select>
    </label>
  );
}
