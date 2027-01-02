'use client';

import dynamic from 'next/dynamic';
import Brand from '@/components/Brand';
import LanguageToggle from '@/components/LanguageToggle';
import { useText } from '@/components/hooks/useText';

// Keep the sharing client out of the offline shell when sharing is disabled.
const SharedSong =
  process.env.CLICKCUE_SHARING === 'on' ? dynamic(() => import('./SharedSong')) : null;

export default function SharedPageContent() {
  const { tt, locale, changeLocale } = useText();
  return (
    <main className="shared-page">
      <header>
        <Brand locale={locale} />
        <LanguageToggle
          compact
          locale={locale}
          onChange={changeLocale}
          label={tt('shared.language')}
        />
      </header>
      {SharedSong ? (
        <SharedSong />
      ) : (
        <section className="shared-error">
          <h1>{tt('shared.eyebrow')}</h1>
          <p>{tt('shared.disabled')}</p>
        </section>
      )}
      <footer>
        <details>
          <summary>{tt('shared.privacy')}</summary>
          <p>{tt('shared.notice')}</p>
        </details>
        <a href="mailto:reski.mulud@gmail.com">{tt('shared.report')}</a>
      </footer>
    </main>
  );
}
