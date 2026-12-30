import type { ReactNode } from 'react';
import Link from 'next/link';
import type { Locale } from '@/lib/i18n';
import type { Translate, Mode } from './types';
import Brand from '@/components/Brand';
import LanguageToggle from '@/components/LanguageToggle';

export default function StudioHeader({
  children,
  mode,
  setMode,
  locale,
  setAppLocale,
  tt,
}: {
  children?: ReactNode;
  mode: Mode;
  setMode: (mode: Mode) => void;
  locale: Locale;
  setAppLocale: (locale: Locale) => void;
  tt: Translate;
}) {
  return (
    <header className="studio-header">
      <div className="studio-brand">
        <Brand locale={locale} />
        <div className="studio-tabs" role="tablist" aria-label={tt('aria.studio-mode')}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'editor'}
            className={mode === 'editor' ? 'active' : ''}
            onClick={() => setMode('editor')}
          >
            {tt('studio.editor')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'live'}
            className={mode === 'live' ? 'active' : ''}
            onClick={() => setMode('live')}
          >
            {tt('studio.live-mode')}
          </button>
        </div>
      </div>
      <div className="studio-top-actions">
        <StudioHelp tt={tt} />
        {children}
        <LanguageToggle locale={locale} onChange={setAppLocale} label={tt('studio.language')} />
      </div>
    </header>
  );
}

export function StudioHelp({ tt }: { tt: Translate }) {
  return (
    <Link
      className="studio-help"
      href="/tutorial"
      target="_blank"
      rel="noopener"
      aria-label={tt('nav.tutorial')}
      title={tt('nav.tutorial')}
    >
      ?
    </Link>
  );
}
