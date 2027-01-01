import LanguageToggle from '@/components/LanguageToggle';
import { useText } from './useText';

export default function PageHeader() {
  const { locale, changeLocale, tt } = useText();
  return (
    <header>
      <a href="/">{tt('home')}</a>
      <LanguageToggle locale={locale} onChange={changeLocale} label={tt('language')} />
    </header>
  );
}
