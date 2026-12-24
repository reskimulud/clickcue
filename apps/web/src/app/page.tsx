'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { getLocale, setLocale, t, type Locale } from '@/lib/i18n';
import LanguageToggle from '@/components/LanguageToggle';
import InfoTooltip from '@/components/InfoTooltip';

function Mark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M5 15l7-10 7 10" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="12" cy="18" r="2.2" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

function FeatureIcon({ name }: { name: 'click' | 'voice' | 'file' | 'local' | 'live' | 'offline' }) {
  const paths: Record<typeof name, ReactNode> = {
    click: (
      <>
        <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
        <circle cx="12" cy="12" r="3.5" />
        <path d="M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
      </>
    ),
    voice: (
      <>
        <path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" strokeLinecap="round" />
      </>
    ),
    file: (
      <>
        <path d="M7 3h7l5 5v13H7z" strokeLinejoin="round" />
        <path d="M14 3v5h5M10 13h6M10 17h6" strokeLinecap="round" />
      </>
    ),
    local: (
      <>
        <path d="M3 7h7l2 2h9v10H3z" strokeLinejoin="round" />
        <path d="M12 12v4M10 14h4" strokeLinecap="round" />
      </>
    ),
    live: (
      <>
        <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
        <path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8" strokeLinecap="round" />
      </>
    ),
    offline: (
      <>
        <path d="M12 20h.01" strokeLinecap="round" />
        <path d="M8.5 16.5a5 5 0 017 0M5.5 13.5a9 9 0 0113 0M2.5 10.5a13 13 0 0119 0" strokeLinecap="round" />
      </>
    ),
  };
  return (
    <span className="feature-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8">
        {paths[name]}
      </svg>
    </span>
  );
}

const features = [
  {
    icon: 'click' as const,
    title: 'feature.click.title',
    body: 'feature.click.body',
  },
  {
    icon: 'voice' as const,
    title: 'feature.voice.title',
    body: 'feature.voice.body',
  },
  {
    icon: 'file' as const,
    title: 'feature.file.title',
    body: 'feature.file.body',
  },
  {
    icon: 'local' as const,
    title: 'feature.local.title',
    body: 'feature.local.body',
  },
  {
    icon: 'live' as const,
    title: 'feature.live.title',
    body: 'feature.live.body',
  },
  {
    icon: 'offline' as const,
    title: 'feature.offline.title',
    body: 'feature.offline.body',
  },
];

export default function LandingPage() {
  const [locale, setLocaleState] = useState<Locale>('en');
  const tt = (key: string, ...args: unknown[]) => t(key, locale, ...args);

  useEffect(() => {
    setLocaleState(getLocale());
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const handleLocaleChange = (next: Locale) => {
    setLocaleState(next);
    setLocale(next);
  };

  return (
    <div className="landing">
      <header className="nav">
        <div className="nav-inner">
          <Link href="/" className="brand" aria-label={tt('aria.home')}>
            <Mark />
            <span>{tt('brand.name')}</span>
          </Link>
          <nav className="nav-links" aria-label={tt('aria.main-nav')}>
            <a href="#fitur">{tt('nav.features')}</a>
            <a href="#cara-kerja">{tt('nav.how-it-works')}</a>
            <LanguageToggle locale={locale} onChange={handleLocaleChange} label={tt('studio.language')} />
            <Link href="/studio" className="btn primary small">
              {tt('nav.open-studio')}
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-glow" aria-hidden="true" />
          <div className="hero-copy">
            <span className="badge">{tt('badge')}</span>
            <h1 dangerouslySetInnerHTML={{ __html: tt('hero.title') }} />
            <p className="lead">{tt('hero.lead')}</p>
            <div className="hero-cta">
              <Link href="/studio" className="btn primary big">
                {tt('hero.cta.open-studio')}
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
              <a href="#cara-kerja" className="btn subtle big">
                {tt('hero.cta.how-it-works')}
              </a>
            </div>
            <p className="hero-note">
              <InfoTooltip text={tt('tooltip.output')} label={tt('tooltip.info')} />
              {tt('hero.note')}
            </p>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <div className="mock-window">
              <div className="mock-bar">
                <span className="mock-dot" />
                <span className="mock-title">{tt('mock.title')}</span>
                <span className="pill ok">{tt('mock.pill')}</span>
              </div>
              <div className="mock-body">
                <div className="mock-row">
                  <span className="mock-label">{tt('mock.label.verse')}</span>
                  <span className="mock-meta">{tt('mock.meta')}</span>
                </div>
                <div className="mock-clicks">
                  {Array.from({ length: 16 }).map((_, index) => (
                    <span
                      key={index}
                      className={index % 4 === 0 ? 'beat accent' : index % 2 === 0 ? 'beat' : 'beat sub'}
                    />
                  ))}
                </div>
                <div className="mock-cue">
                  <span className="mock-cue-tag">{tt('mock.cue.tag')}</span>
                  <strong>{tt('mock.cue.text')}</strong>
                  <span className="mock-wave">
                    {[6, 14, 20, 10, 24, 16, 8, 22, 12, 18, 6, 14, 20, 9, 16, 7].map((height, index) => (
                      <i key={index} style={{ height: `${height}px` }} />
                    ))}
                  </span>
                </div>
                <div className="mock-controls">
                  <span className="mock-play">{tt('mock.play')}</span>
                  <span className="mock-rect">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="mock-meta">{tt('mock.meta2')}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="strip" aria-label={tt('aria.highlights')}>
          <div className="strip-item">
            <strong>{tt('strip.account')}</strong>
            <span>{tt('strip.account.body')}</span>
          </div>
          <div className="strip-item">
            <strong>{tt('strip.backing')}</strong>
            <span>{tt('strip.backing.body')}</span>
          </div>
          <div className="strip-item">
            <strong>{tt('strip.share')}</strong>
            <span>{tt('strip.share.body')}</span>
          </div>
        </section>

        <section id="fitur" className="features">
          <div className="section-head">
            <span className="eyebrow">{tt('features.title')}</span>
            <h2>{tt('features.heading')}</h2>
            <p>{tt('features.body')}</p>
          </div>
          <div className="feature-grid">
            {features.map((feature) => (
              <article className="feature-card" key={feature.title}>
                <FeatureIcon name={feature.icon} />
                <h3>{tt(feature.title)}</h3>
                <p>{tt(feature.body)}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="cara-kerja" className="steps">
          <div className="section-head">
            <span className="eyebrow">{tt('steps.title')}</span>
            <h2>{tt('steps.heading')}</h2>
          </div>
          <ol className="step-grid">
            <li>
              <span className="step-num">1</span>
              <h3>{tt('step1.title')}</h3>
              <p>{tt('step1.body')}</p>
            </li>
            <li>
              <span className="step-num">2</span>
              <h3>{tt('step2.title')}</h3>
              <p>{tt('step2.body')}</p>
            </li>
            <li>
              <span className="step-num">3</span>
              <h3>{tt('step3.title')}</h3>
              <p>{tt('step3.body')}</p>
            </li>
          </ol>
        </section>

        <section className="cta-band">
          <div>
            <span className="eyebrow">{tt('cta.title')}</span>
            <h2>{tt('cta.heading')}</h2>
            <p>{tt('cta.body')}</p>
          </div>
          <Link href="/studio" className="btn primary big">
            {tt('cta.button')}
          </Link>
        </section>
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <Link href="/" className="brand">
            <Mark />
            <span>{tt('brand.name')}</span>
          </Link>
          <p>{tt('footer.tagline')}</p>
        </div>
      </footer>
    </div>
  );
}
