import Image from 'next/image';
import { useRef, useState } from 'react';
import { t } from '@/lib/i18n';
import { screenshots, type Shot } from '@/content/tutorial/screenshots';
import { useGuide } from './hooks/useGuide';

export default function Screenshot({ name }: { name: Shot }) {
  const { locale } = useGuide();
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
        aria-label={t('guide.enlarge', locale, alt)}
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
          <button onClick={() => setZoom(!zoom)}>{zoom ? t('guide.fit', locale) : '100%'}</button>
          <button onClick={() => dialog.current?.close()} aria-label={t('guide.close', locale)}>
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
