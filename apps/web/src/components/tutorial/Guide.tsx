'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { t } from '@/lib/i18n';
import { chapters, lessons, type Lesson } from '@/content/tutorial/lessons';
import { screenshots, type Shot } from '@/content/tutorial/screenshots';
import { LessonTitle, useGuide } from './TutorialShell';

function formatText(text: string) {
  return text.split('**').map((part, k) => (k % 2 ? <strong key={k}>{part}</strong> : part));
}

function Screenshot({ name }: { name: Shot }) {
  const { locale } = useGuide();
  const id = locale === 'id';
  const { width, height, alt } = screenshots[name][locale];
  const src = '/tutorial/screenshots/' + locale + '/' + name + '.webp';
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(false);
  return (
    <figure
      className="guide-shot"
      style={{ maxWidth: Math.min(width / 2, Math.round((510 * width) / height)) }}
    >
      <button
        aria-haspopup="dialog"
        aria-label={(id ? 'Perbesar gambar, ' : 'Enlarge screenshot, ') + alt}
        onClick={() => dialog.current?.showModal()}
      >
        <Image unoptimized src={src} alt={alt} width={width} height={height} loading="lazy" />
      </button>
      <figcaption>
        {alt}
        <span aria-hidden="true">⤢</span>
      </figcaption>
      <dialog
        className="guide-lightbox"
        ref={dialog}
        aria-label={alt}
        onClose={() => setZoom(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div>
          <button onClick={() => setZoom(!zoom)}>{zoom ? (id ? 'Sesuaikan' : 'Fit') : '100%'}</button>
          <button onClick={() => dialog.current?.close()} aria-label={id ? 'Tutup' : 'Close'}>
            ×
          </button>
        </div>
        <section>
          <Image
            unoptimized
            src={src}
            width={width}
            height={height}
            alt={alt}
            className={zoom ? 'full' : ''}
          />
        </section>
      </dialog>
    </figure>
  );
}

function LessonVideo({ slug, video }: { slug: string; video: NonNullable<Lesson['video']> }) {
  const { locale } = useGuide();
  const id = locale === 'id';
  const title = video.title[locale];
  // Capture the language on play so changing the guide language won't restart the video.
  const [src, setSrc] = useState('');
  const player = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (src) player.current?.focus({ preventScroll: true });
  }, [src]);
  function play() {
    const params = new URLSearchParams({
      autoplay: '1',
      playsinline: '1',
      hl: locale,
      cc_lang_pref: locale,
      cc_load_policy: '1',
      rel: '0',
    });
    setSrc(`https://www.youtube-nocookie.com/embed/${video.youtubeId}?${params}`);
  }
  return (
    <figure className="guide-video">
      {src ? (
        <iframe
          ref={player}
          title={title}
          src={src}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button
          type="button"
          aria-label={`${id ? 'Putar video' : 'Play video'} — ${title} (${video.duration})`}
          onClick={play}
        >
          <Image
            unoptimized
            src={`/tutorial/posters/${video.poster ?? slug}.webp`}
            alt=""
            width={1920}
            height={1080}
          />
          <svg width="28" height="28" viewBox="0 0 28 28" fill="currentColor" aria-hidden="true">
            <path d="M8 4 24 14 8 24Z" />
          </svg>
        </button>
      )}
      <figcaption>
        <div>
          <strong>{title}</strong>
          {video.duration} · {id ? 'Narasi bahasa Inggris' : 'English narration'}
        </div>
        <a href={`https://youtu.be/${video.youtubeId}`} target="_blank" rel="noopener noreferrer">
          {id ? 'Tonton di YouTube' : 'Watch on YouTube'}
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M3 13 13 3M4 3h9v9" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </a>
      </figcaption>
    </figure>
  );
}

export function TutorialHome() {
  const { locale, read } = useGuide();
  const id = locale === 'id';
  const next = lessons.find((l) => !read.includes(l.slug)) ?? lessons[0]!;
  return (
    <article className="guide-page">
      <p className="guide-kicker">
        {chapters.length} {id ? 'bab' : 'chapters'} · {lessons.length} {id ? 'materi' : 'lessons'}
      </p>
      <h1>{id ? 'Panduan ClickCue' : 'ClickCue Tutorial'}</h1>
      <p className="guide-lead">
        {id
          ? 'Susun lagu, atur click dan cue suara, lalu siapkan monitor untuk panggung. Ikuti langkahnya di Studio atau pilih topik yang kamu butuhkan.'
          : 'Arrange a song, set up a click and voice cues, then take your monitor mix on stage. Follow along in Studio or jump to a topic below.'}
      </p>
      <div className="guide-start">
        <Link className="btn primary" href={'/tutorial/' + next.slug}>
          {read.length && read.length < lessons.length
            ? id
              ? 'Lanjut belajar'
              : 'Continue'
            : id
              ? 'Mulai belajar'
              : 'Start learning'}{' '}
          →
        </Link>
        <Link className="btn subtle" href="/tutorial/studio-overview">
          {lessons[1]!.title[locale]}
        </Link>
      </div>
      <Screenshot name="studio" />
      <h2>{id ? 'Jelajahi materi' : 'Browse lessons'}</h2>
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

export function Article({ slug }: { slug: string }) {
  const { locale, read, toggleRead } = useGuide();
  const id = locale === 'id';
  const index = lessons.findIndex((item) => item.slug === slug);
  const lesson = lessons[index]!;
  const chapter = chapters.find((c) => c.lessons.includes(lesson))!;
  const previous = lessons[index - 1];
  const next = lessons[index + 1];
  const done = read.includes(slug);
  const home = id ? 'Daftar isi' : 'Overview';
  return (
    <article className="guide-page">
      <nav className="guide-crumb" aria-label={id ? 'Lokasi materi' : 'Breadcrumb'}>
        <Link href="/tutorial">{t('nav.tutorial', locale)}</Link>
        <span>/</span>
        {chapter.title[locale]}
      </nav>
      <p className="guide-kicker">
        {id ? 'Materi' : 'Lesson'} {String(index + 1).padStart(2, '0')} / {lessons.length}
      </p>
      <h1>{lesson.title[locale]}</h1>
      <p className="guide-lead">{formatText(lesson.intro[locale])}</p>
      {lesson.video && <LessonVideo key={slug} slug={slug} video={lesson.video} />}
      <ol className="guide-steps">
        {lesson.steps.map(({ text, image }, i) => (
          <li key={i}>
            <p>{formatText(text[locale])}</p>
            {image && <Screenshot name={image} />}
          </li>
        ))}
      </ol>
      <aside className={lesson.important ? 'guide-tip important' : 'guide-tip'}>
        <strong>{lesson.important ? (id ? 'Penting' : 'Important') : id ? 'Tips' : 'Tip'}</strong>
        <p>{formatText(lesson.tip[locale])}</p>
      </aside>
      <button aria-pressed={done} className="guide-read btn subtle" onClick={() => toggleRead(slug)}>
        <span aria-hidden="true">{done ? '✓' : '○'}</span>
        {done ? (id ? 'Sudah dibaca' : 'Completed') : id ? 'Tandai sudah dibaca' : 'Mark as read'}
      </button>
      <nav className="guide-pager" aria-label={id ? 'Navigasi materi' : 'Lesson navigation'}>
        <Link href={previous ? '/tutorial/' + previous.slug : '/tutorial'}>
          <span>← {id ? 'Sebelumnya' : 'Previous'}</span>
          {previous?.title[locale] ?? home}
        </Link>
        <Link href={next ? '/tutorial/' + next.slug : '/tutorial'}>
          <span>{next ? (id ? 'Selanjutnya' : 'Next') : home} →</span>
          {next?.title[locale] ?? t('nav.tutorial', locale)}
        </Link>
      </nav>
    </article>
  );
}
