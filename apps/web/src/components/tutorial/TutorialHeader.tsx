import Link from 'next/link';
import LanguageToggle from '@/components/LanguageToggle';
import Brand from '@/components/Brand';
import { t, type Locale } from '@/lib/i18n';
import { useGuide } from './hooks/useGuide';

export default function TutorialHeader({
  openMenu,
  changeLocale,
}: {
  openMenu: () => void;
  changeLocale: (locale: Locale) => void;
}) {
  const { locale } = useGuide();
  const menu = t('guide.contents', locale);
  return (
    <header className="guide-header">
      <Brand locale={locale} />
      <Link className="guide-home" href="/tutorial">
        {t('nav.tutorial', locale)}
      </Link>
      <button className="guide-menu" aria-haspopup="dialog" aria-label={menu} onClick={openMenu}>
        <svg
          width="20"
          height="20"
          aria-hidden="true"
          viewBox="0 0 20 20"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <path d="M1 4h18M1 10h18M1 16h18" />
        </svg>
        <span>{menu}</span>
      </button>
      <LanguageToggle
        compact
        locale={locale}
        label={t('studio.language', locale)}
        onChange={changeLocale}
      />
      <Link className="btn primary small" href="/studio">
        {t('nav.open-studio', locale)}{' '}
        <svg
          aria-hidden="true"
          width="15"
          height="15"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <path d="M3 13 13 3M4 3h9v9" />
        </svg>
      </Link>
    </header>
  );
}
