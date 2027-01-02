import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import Brand from '@/components/Brand';
import { t, type Locale } from '@/lib/i18n';
import Icon from './Icon';
import { LanguageSelect } from '@/components/LanguageToggle';

export default function LandingHeader({
  locale,
  change,
}: {
  locale: Locale;
  change: (value: Locale) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!expanded) return;
    function outside(e: Event) {
      if (!header.current?.contains(e.target as Node)) setExpanded(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setExpanded(false);
        menu.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [expanded]);
  return (
    <header className="lp-header" ref={header}>
      <div className="lp-width">
        <Brand locale={locale} />
        <div className="lp-tools">
          <label className="lp-language">
            <Icon name="globe" size={17} />
            {locale.toUpperCase()}
            <svg
              width="13"
              height="13"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="m3 6 5 5 5-5" />
            </svg>
            <LanguageSelect
              compact
              locale={locale}
              label={t('studio.language', locale)}
              onChange={change}
            />
          </label>
          <Link className="lp-button lp-primary" href="/studio">
            {t('nav.open-studio', locale)}
            <Icon name="external" size={16} />
          </Link>
          <button
            className="lp-menu"
            aria-label="Menu"
            ref={menu}
            aria-expanded={expanded}
            aria-controls="landing-nav"
            onClick={() => setExpanded(!expanded)}
          >
            <Icon name={expanded ? 'close' : 'menu'} />
          </button>
        </div>
        <nav
          id="landing-nav"
          aria-label={t('aria.main-nav', locale)}
          className={expanded ? 'expanded' : ''}
          onClick={() => setExpanded(false)}
        >
          <a href="#fitur">{t('nav.features', locale)}</a>
          <a href="#cara-kerja">{t('nav.how-it-works', locale)}</a>
          <Link href="/tutorial">{t('nav.tutorial', locale)}</Link>
          <a href="#faq">FAQ</a>
        </nav>
      </div>
    </header>
  );
}
