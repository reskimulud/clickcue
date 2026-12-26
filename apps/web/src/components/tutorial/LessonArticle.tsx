'use client';

import Link from 'next/link';
import { t } from '@/lib/i18n';
import { chapters, lessons } from '@/content/tutorial/lessons';
import { useGuide } from './hooks/useGuide';
import Screenshot from './Screenshot';
import LessonVideo from '@/components/LessonVideo';

function formatText(text: string) {
  return text.split('**').map((part, k) => (k % 2 ? <strong key={k}>{part}</strong> : part));
}

export function LessonArticle({ slug }: { slug: string }) {
  const { locale, read, toggleRead } = useGuide();
  const index = lessons.findIndex((item) => item.slug === slug);
  const lesson = lessons[index]!;
  const chapter = chapters.find((c) => c.lessons.includes(lesson))!;
  const previous = lessons[index - 1];
  const next = lessons[index + 1];
  const done = read.includes(slug);
  const home = t('guide.overview', locale);
  return (
    <article className="guide-page">
      <nav className="guide-crumb" aria-label={t('guide.breadcrumb', locale)}>
        <Link href="/tutorial">{t('nav.tutorial', locale)}</Link>
        <span>/</span>
        {chapter.title[locale]}
      </nav>
      <p className="guide-kicker">
        {t('guide.lesson', locale)} {String(index + 1).padStart(2, '0')} / {lessons.length}
      </p>
      <h1>{lesson.title[locale]}</h1>
      <p className="guide-lead">{formatText(lesson.intro[locale])}</p>
      {lesson.video && <LessonVideo locale={locale} key={slug} slug={slug} video={lesson.video} />}
      <ol className="guide-steps">
        {lesson.steps.map(({ text, image }, i) => (
          <li key={i}>
            <p>{formatText(text[locale])}</p>
            {image && <Screenshot name={image} />}
          </li>
        ))}
      </ol>
      <aside className={lesson.important ? 'guide-tip important' : 'guide-tip'}>
        <strong>{lesson.important ? t('guide.important', locale) : t('guide.tip', locale)}</strong>
        <p>{formatText(lesson.tip[locale])}</p>
      </aside>
      <button
        aria-pressed={done}
        className="guide-read btn subtle"
        onClick={() => toggleRead(slug)}
      >
        <span aria-hidden="true">{done ? '✓' : '○'}</span>
        {done ? t('guide.completed', locale) : t('guide.mark', locale)}
      </button>
      <nav className="guide-pager" aria-label={t('guide.pager', locale)}>
        <Link href={previous ? '/tutorial/' + previous.slug : '/tutorial'}>
          <span>← {t('guide.previous', locale)}</span>
          {previous?.title[locale] ?? home}
        </Link>
        <Link href={next ? '/tutorial/' + next.slug : '/tutorial'}>
          <span>{next ? t('guide.next', locale) : home} →</span>
          {next?.title[locale] ?? t('nav.tutorial', locale)}
        </Link>
      </nav>
    </article>
  );
}
