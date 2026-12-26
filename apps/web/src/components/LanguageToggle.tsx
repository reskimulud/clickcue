import { LOCALES, getLanguageName, type Locale } from '@/lib/i18n';

type LanguageProps = { locale: Locale; onChange: (next: Locale) => void; label: string };

export function LanguageSelect({ locale, onChange, label }: LanguageProps) {
  return (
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
  );
}

export default function LanguageToggle(props: LanguageProps) {
  return (
    <label className="lang-toggle">
      <span>{props.label}</span>
      <LanguageSelect {...props} />
    </label>
  );
}
