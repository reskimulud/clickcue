'use client';

import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import LanguageToggle from '@/components/LanguageToggle';
import Mark from '@/components/Mark';
import { getLocale, setLocale, t, type Locale } from '@/lib/i18n';
import { chapters, lessons, searchLessons, type Lesson } from '@/content/tutorial/lessons';
import { progressKey, readProgress } from '@/content/tutorial/progress';

type GuideState = { locale: Locale; read: string[]; toggleRead: (slug: string) => void };
const GuideContext = createContext<GuideState | null>(null);
export function useGuide() {
  const state = useContext(GuideContext);
  if (!state) throw new Error('Missing tutorial layout');
  return state;
}

export function LessonTitle({ lesson }: { lesson: Lesson }) {
  const { locale } = useGuide();
  return (
    <>
      {lesson.title[locale]}
      {lesson.video && (
        <small
          role="img"
          className="guide-video-time"
          aria-label={'Video ' + lesson.video.duration}
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
            <path d="M2 0.5 9 5 2 9.5Z" />
          </svg>
          {lesson.video.duration}
        </small>
      )}
    </>
  );
}

function Contents({ slug, close }: { slug: string | null; close?: () => void }) {
  const { locale, read } = useGuide();
  const id = locale === 'id';
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const nav = useRef<HTMLElement>(null);
  const results = query.trim() ? searchLessons(query) : null;

  useEffect(() => {
    const current = lessons.find((l) => l.slug === slug);
    const chapter = chapters.find((c) => current && c.lessons.includes(current));
    if (chapter) setCollapsed((prev) => prev.filter((key) => key !== chapter.title.en));
    setQuery('');
  }, [slug]);

  useEffect(() => {
    if (query) return;
    const frame = requestAnimationFrame(() =>
      nav.current
        ?.querySelector('[aria-current=page]')
        ?.scrollIntoView({ block: 'nearest', behavior: 'instant' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [slug, query]);

  function item(lesson: Lesson) {
    const done = read.includes(lesson.slug);
    return (
      <Link
        key={lesson.slug}
        prefetch={false}
        href={'/tutorial/' + lesson.slug}
        onClick={close}
        aria-current={lesson.slug === slug ? 'page' : undefined}
      >
        <span
          className={done ? 'guide-done' : ''}
          aria-label={done ? (id ? 'Sudah dibaca' : 'Read') : undefined}
        >
          {done ? '✓' : String(lessons.indexOf(lesson) + 1).padStart(2, '0')}
        </span>
        <LessonTitle lesson={lesson} />
      </Link>
    );
  }

  const placeholder = id ? 'Cari panduan…' : 'Search tutorials…';
  return (
    <div className="guide-contents">
      <div className="guide-tools">
        <div className="guide-stat">
          <span>{id ? 'Progres baca' : 'Reading progress'}</span>
          <strong>
            {read.length} / {lessons.length}
          </strong>
        </div>
        <progress
          value={read.length}
          max={lessons.length}
          aria-label={id ? 'Progres baca' : 'Reading progress'}
        />
        <label className="guide-search">
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 6 6" />
          </svg>
          <input
            type="search"
            placeholder={placeholder}
            aria-label={placeholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      <nav ref={nav} aria-label={id ? 'Daftar materi' : 'Lessons'}>
        {results ? (
          <>
            <p role="status">
              {results.length} {id ? 'hasil' : 'results'}
            </p>
            {results.map(item)}
            <button className="guide-clear" onClick={() => setQuery('')}>
              {id ? 'Tampilkan semua materi' : 'Show all lessons'}
            </button>
          </>
        ) : (
          <>
            <Link href="/tutorial" onClick={close} aria-current={!slug ? 'page' : undefined}>
              <span aria-hidden="true">☷</span>
              {id ? 'Daftar isi' : 'Overview'}
            </Link>
            {chapters.map((chapter) => {
              const key = chapter.title.en;
              const open = !collapsed.includes(key);
              return (
                <section key={key}>
                  <h2>
                    <button
                      aria-expanded={open}
                      onClick={() =>
                        setCollapsed(open ? [...collapsed, key] : collapsed.filter((k) => k !== key))
                      }
                    >
                      {chapter.title[locale]}
                      <svg
                        width="14"
                        height="14"
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                      >
                        <path d="m4 6 4 4 4-4" />
                      </svg>
                    </button>
                  </h2>
                  {open && chapter.lessons.map(item)}
                </section>
              );
            })}
          </>
        )}
      </nav>
    </div>
  );
}

export default function TutorialShell({ children }: { children: ReactNode }) {
  const slug = useSelectedLayoutSegment();
  const [locale, changeLocale] = useState<Locale>('en');
  const [read, setRead] = useState<string[]>([]);
  const drawer = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const id = locale === 'id';
  const menu = id ? 'Daftar isi' : 'Contents';
  useEffect(() => {
    changeLocale(getLocale());
    try {
      setRead(readProgress(localStorage.getItem(progressKey)));
    } catch {
      /* Storage may be blocked. */
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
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

  function toggleRead(key: string) {
    const next = read.includes(key) ? read.filter((k) => k !== key) : [...read, key];
    setRead(next);
    try {
      localStorage.setItem(progressKey, JSON.stringify(next));
    } catch {
      /* Keep progress for this session. */
    }
  }

  return (
    <GuideContext.Provider value={{ locale, read, toggleRead }}>
      <div className="guide">
        <a className="guide-skip" href="#guide-article">
          {id ? 'Langsung ke materi' : 'Skip to lesson'}
        </a>
        <header className="guide-header">
          <Link href="/" className="brand" aria-label={t('aria.home', locale)}>
            <Mark />
            <span>ClickCue</span>
          </Link>
          <Link className="guide-home" href="/tutorial">
            {t('nav.tutorial', locale)}
          </Link>
          <button
            className="guide-menu"
            aria-haspopup="dialog"
            aria-label={menu}
            onClick={() => {
              drawer.current?.showModal();
              drawer.current
                ?.querySelector('[aria-current=page]')
                ?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            }}
          >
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
            locale={locale}
            label={t('studio.language', locale)}
            onChange={(next) => {
              changeLocale(next);
              setLocale(next);
            }}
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
        <aside className="guide-side">
          <Contents slug={slug} />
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
            <button aria-label={id ? 'Tutup' : 'Close'} onClick={() => drawer.current?.close()}>
              ×
            </button>
          </div>
          <Contents slug={slug} close={() => drawer.current?.close()} />
        </dialog>
        <main id="guide-article" className="guide-main" ref={main} tabIndex={-1}>
          {children}
        </main>
      </div>
    </GuideContext.Provider>
  );
}
