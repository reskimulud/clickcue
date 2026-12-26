import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { chapters, lessons, searchLessons, type Lesson } from '@/content/tutorial/lessons';
import { t } from '@/lib/i18n';
import { useGuide } from './hooks/useGuide';
import { LessonTitle } from './LessonTitle';

export default function TutorialContents({
  slug,
  close,
}: {
  slug: string | null;
  close?: () => void;
}) {
  const { locale, read } = useGuide();
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const nav = useRef<HTMLElement>(null);
  const results = query.trim() ? searchLessons(query) : null;

  // Reset the filter on navigation, keeping unrelated chapters collapsed.
  const [previousSlug, setPreviousSlug] = useState(slug);
  if (slug !== previousSlug) {
    setPreviousSlug(slug);
    const chapter = chapters.find((c) => c.lessons.some((l) => l.slug === slug));
    if (chapter) setCollapsed(collapsed.filter((key) => key !== chapter.title.en));
    setQuery('');
  }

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
          aria-label={done ? t('guide.read', locale) : undefined}
        >
          {done ? '✓' : String(lessons.indexOf(lesson) + 1).padStart(2, '0')}
        </span>
        <LessonTitle lesson={lesson} />
      </Link>
    );
  }

  const placeholder = t('guide.search', locale);
  return (
    <div className="guide-contents">
      <div className="guide-tools">
        <div className="guide-stat">
          <span>{t('guide.progress', locale)}</span>
          <strong>
            {read.length} / {lessons.length}
          </strong>
        </div>
        <progress
          value={read.length}
          max={lessons.length}
          aria-label={t('guide.progress', locale)}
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
      <nav ref={nav} aria-label={t('guide.lessons', locale)}>
        {results ? (
          <>
            <p role="status">{t('guide.results', locale, results.length)}</p>
            {results.map(item)}
            <button className="guide-clear" onClick={() => setQuery('')}>
              {t('guide.show-all', locale)}
            </button>
          </>
        ) : (
          <>
            <Link href="/tutorial" onClick={close} aria-current={!slug ? 'page' : undefined}>
              <span aria-hidden="true">☷</span>
              {t('guide.overview', locale)}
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
                        setCollapsed(
                          open ? [...collapsed, key] : collapsed.filter((k) => k !== key),
                        )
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
