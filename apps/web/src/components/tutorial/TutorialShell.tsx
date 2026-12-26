'use client';

import { useSelectedLayoutSegment } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { t, type Locale } from '@/lib/i18n';
import { lessons } from '@/content/tutorial/lessons';
import { useLocale } from '@/components/hooks/useLocale';
import { GuideContext } from './hooks/useGuide';
import { useReadingProgress } from './hooks/useReadingProgress';
import TutorialHeader from './TutorialHeader';
import TutorialContents from './TutorialContents';

export default function TutorialShell({ children }: { children: ReactNode }) {
  const slug = useSelectedLayoutSegment();
  const { locale, changeLocale } = useLocale();
  const { read, toggleRead } = useReadingProgress();
  const drawer = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const menu = t('guide.contents', locale);
  useEffect(() => {
    const lesson = lessons.find((l) => l.slug === slug);
    const title = (lang: Locale) =>
      (lesson ? lesson.title[lang] + ' · ' : '') + t('nav.tutorial', lang) + ' · ClickCue';
    document.title = title(locale);
    if (locale === 'en') return;

    // Next can commit the static English metadata after the localized content hydrates.
    // Only replace this route's title, never the title of a page we navigate to.
    const observer = new MutationObserver(() => {
      if (document.title === title('en')) document.title = title(locale);
    });
    observer.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [locale, slug]);
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 901px)');
    const close = () => {
      if (wide.matches) drawer.current?.close();
    };
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);
  useEffect(() => {
    drawer.current?.close();
    main.current?.scrollTo(0, 0);
  }, [slug]);

  function openMenu() {
    drawer.current?.showModal();
    drawer.current
      ?.querySelector('[aria-current=page]')
      ?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  return (
    <GuideContext.Provider value={{ locale, read, toggleRead }}>
      <div className="guide">
        <a className="guide-skip" href="#guide-article">
          {t('guide.skip', locale)}
        </a>
        <TutorialHeader changeLocale={changeLocale} openMenu={openMenu} />
        <aside className="guide-side">
          <TutorialContents slug={slug} />
        </aside>
        <dialog
          className="guide-drawer"
          ref={drawer}
          aria-label={menu}
          onClick={(e) => {
            if (e.target === e.currentTarget) drawer.current?.close();
          }}
        >
          <div className="guide-drawer-title">
            {menu}
            <button aria-label={t('guide.close', locale)} onClick={() => drawer.current?.close()}>
              ×
            </button>
          </div>
          <TutorialContents slug={slug} close={() => drawer.current?.close()} />
        </dialog>
        <main id="guide-article" className="guide-main" ref={main} tabIndex={-1}>
          {children}
        </main>
      </div>
    </GuideContext.Provider>
  );
}
