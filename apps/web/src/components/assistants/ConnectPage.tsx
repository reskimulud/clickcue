'use client';

import dynamic from 'next/dynamic';
import Brand from '@/components/Brand';
import LanguageToggle from '@/components/LanguageToggle';
import { useText } from '@/components/hooks/useText';

// Do not pull the account client into the offline Studio bundle when MCP is off.
const ConnectRequest =
  process.env.CLICKCUE_MCP === 'on' ? dynamic(() => import('./ConnectRequest')) : null;

export default function ConnectPage() {
  const { tt, locale, changeLocale } = useText();
  return (
    <main className="connect-page">
      <header>
        <Brand locale={locale} />
        <LanguageToggle
          compact
          locale={locale}
          onChange={changeLocale}
          label={tt('shared.language')}
        />
      </header>
      {ConnectRequest ? (
        <ConnectRequest />
      ) : (
        <section className="connect-info">
          <h1>{tt('assistant.title')}</h1>
          <p>{tt('assistant.disabled')}</p>
        </section>
      )}
    </main>
  );
}
