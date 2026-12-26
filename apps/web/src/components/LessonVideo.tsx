'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import type { Lesson } from '@/content/tutorial/lessons';
import { t, type Locale } from '@/lib/i18n';
import './lesson-video.css';

export default function LessonVideo({
  slug,
  video,
  locale,
  onPlay,
}: {
  slug: string;
  video: NonNullable<Lesson['video']>;
  locale: Locale;
  onPlay?: () => void;
}) {
  const title = video.title[locale];
  // Capture the language on play so changing the guide language won't restart the video.
  const [src, setSrc] = useState('');
  const player = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (src) player.current?.focus({ preventScroll: true });
  }, [src]);
  function play() {
    onPlay?.();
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
          aria-label={`${t('video.play', locale)} — ${title} (${video.duration})`}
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
          {video.duration} · {t('video.narration', locale)}
        </div>
        <a href={`https://youtu.be/${video.youtubeId}`} target="_blank" rel="noopener noreferrer">
          {t('video.watch', locale)}
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M3 13 13 3M4 3h9v9" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </a>
      </figcaption>
    </figure>
  );
}
