'use client';

import Link from 'next/link';
import localFont from 'next/font/local';
import { useEffect, useRef, useState } from 'react';
import { getLocale, getLanguageName, LOCALES, setLocale, t, type Locale } from '@/lib/i18n';
import Brand from '@/components/Brand';
import LessonVideo from '@/components/LessonVideo';
import { introductionVideo } from '@/content/tutorial/introductionVideo';
import Hero from '@/components/landing/Hero';
import Icon from '@/components/landing/Icon';
import Showcase from '@/components/landing/Showcase';
import FeatureArt from '@/components/landing/FeatureArt';
import { benefits, faq, features, steps } from '@/components/landing/content';
import './landing.css';

const inter = localFont({ src: './fonts/inter.woff2', weight: '100 900' });

function Header({ locale, change }: { locale: Locale; change: (value: Locale) => void }) {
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
            <select
              aria-label={t('studio.language', locale)}
              value={locale}
              onChange={(e) => change(e.target.value as Locale)}
            >
              {LOCALES.map((lang) => (
                <option key={lang} value={lang}>
                  {getLanguageName(lang)}
                </option>
              ))}
            </select>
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

export default function LandingPage() {
  const [locale, updateLocale] = useState<Locale>('en');
  const [videoKey, setVideoKey] = useState(0);
  const demo = useRef<{ stop: () => void }>(null);
  const tt = (key: string) => t(key, locale);
  useEffect(() => updateLocale(getLocale()), []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  function change(next: Locale) {
    updateLocale(next);
    setLocale(next);
  }
  return (
    <div className={'landing ' + inter.className} lang={locale}>
      <Header locale={locale} change={change} />
      <main>
        <Hero locale={locale} ref={demo} onPlay={() => setVideoKey((v) => v + 1)} />
        <ul className="lp-width lp-benefits" aria-label={t('aria.highlights', locale)}>
          {benefits.map(([icon, label]) => (
            <li key={icon}>
              <Icon name={icon} size={21} />
              {tt(label)}
            </li>
          ))}
        </ul>
        <Showcase locale={locale} />
        <section id="fitur" className="lp-section lp-width lp-features">
          <div className="lp-kicker">{t('nav.features', locale)}</div>
          <h2>{tt('features.heading')}</h2>
          <div className="lp-cards">
            {features.map((feature) => (
              <article key={feature.icon}>
                <h3>{tt(feature.title)}</h3>
                <p>{tt(feature.description)}</p>
                <div className="lp-art" aria-hidden="true">
                  <FeatureArt icon={feature.icon} />
                </div>
              </article>
            ))}
          </div>
        </section>
        <section id="cara-kerja" className="lp-width lp-section lp-learn">
          <div>
            <div className="lp-kicker">{t('nav.how-it-works', locale)}</div>
            <h2>{tt('steps.heading')}</h2>
            <ol>
              {steps.map(([title, detail], index) => (
                <li key={title}>
                  <span>0{index + 1}</span>
                  <div>
                    <h3>{tt(title)}</h3>
                    <p>{tt(detail)}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link href="/tutorial">
              {tt('steps.tutorial')}
              <Icon name="arrow" size={18} />
            </Link>
          </div>
          <LessonVideo
            key={videoKey}
            locale={locale}
            video={introductionVideo}
            slug="introduction"
            onPlay={() => demo.current?.stop()}
          />
        </section>
        <section className="lp-section lp-width lp-faq" id="faq">
          <div>
            <div className="lp-kicker">FAQ</div>
            <h2>{tt('faq.heading')}</h2>
          </div>
          <div>
            {faq.map(([title, body]) => (
              <details key={title}>
                <summary>{tt(title)}</summary>
                <p>{tt(body)}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="lp-section lp-end">
          <div className="lp-width">
            <h2>{tt('cta.heading')}</h2>
            <p>{tt('cta.body')}</p>
            <Link className="lp-button lp-primary" href="/studio">
              {t('nav.open-studio', locale)}
              <Icon name="arrow" size={19} />
            </Link>
          </div>
        </section>
      </main>
      <footer className="lp-width lp-footer">
        <Brand locale={locale} />
        <span>{tt('footer.source')} · MIT</span>
        <Link href="/studio">Studio</Link>
        <Link href="/tutorial">{t('nav.tutorial', locale)}</Link>
        <a href="https://github.com/reskimulud/clickcue">
          GitHub <Icon name="external" size={15} />
        </a>
      </footer>
    </div>
  );
}
