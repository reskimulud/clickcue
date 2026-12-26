'use client';

import Link from 'next/link';
import { t } from '@/lib/i18n';
import { chapters, lessons } from '@/content/tutorial/lessons';
import { useGuide } from './hooks/useGuide';
import Screenshot from './Screenshot';
import { LessonTitle } from './LessonTitle';

export function TutorialHome() {
  const { locale, read } = useGuide();
  const next = lessons.find((l) => !read.includes(l.slug)) ?? lessons[0]!;
  return (
    <article className="guide-page">
      <p className="guide-kicker">{t('guide.summary', locale, chapters.length, lessons.length)}</p>
      <h1>{t('guide.heading', locale)}</h1>
      <p className="guide-lead">{t('guide.lead', locale)}</p>
      <div className="guide-start">
        <Link className="btn primary" href={'/tutorial/' + next.slug}>
          {read.length && read.length < lessons.length
            ? t('guide.continue', locale)
            : t('guide.start', locale)}{' '}
          →
        </Link>
        <Link className="btn subtle" href="/tutorial/studio-overview">
          {lessons[1]!.title[locale]}
        </Link>
      </div>
      <Screenshot name="studio" />
      <h2>{t('guide.browse', locale)}</h2>
      <div className="guide-index">
        {chapters.map((chapter, i) => (
          <section key={chapter.title.en}>
            <h3>
              <span>{String(i + 1).padStart(2, '0')}</span>
              {chapter.title[locale]}
            </h3>
            {chapter.lessons.map((l) => (
              <Link href={'/tutorial/' + l.slug} prefetch={false} key={l.slug}>
                <LessonTitle lesson={l} />
                <span aria-hidden="true">{read.includes(l.slug) ? '✓' : '→'}</span>
              </Link>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
