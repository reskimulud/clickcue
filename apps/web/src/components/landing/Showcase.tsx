import Image from 'next/image';
import { useRef, useState } from 'react';
import { t, type Locale } from '@/lib/i18n';
import { screenshots } from '@/content/tutorial/screenshots';
import { views } from './content';
import Icon from './Icon';

export default function Showcase({ locale }: { locale: Locale }) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const tt = (key: string) => t(key, locale);
  const view = views[index]!;
  const shot = screenshots[view.image][locale];
  const source = `/tutorial/screenshots/${locale}/${view.image}.webp`;
  return (
    <section className="lp-width lp-section lp-showcase" id="studio">
      <h2>
        {tt('showcase.heading')} <span>ClickCue</span>
      </h2>
      <div className="lp-tabs" role="group" aria-label={tt('showcase.views')}>
        {views.map((item, i) => (
          <button key={item.icon} aria-pressed={i === index} onClick={() => setIndex(i)}>
            <Icon name={item.icon} size={17} />
            {tt(item.name)}
          </button>
        ))}
      </div>
      <p aria-live="polite">{tt(view.detail)}</p>
      <button
        className="lp-screen"
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
        aria-label={tt('showcase.enlarge') + ' — ' + shot.alt}
      >
        <Image src={source} unoptimized {...shot} alt={shot.alt} />
        <span>
          <Icon name="expand" size={18} />
        </span>
      </button>
      <dialog
        className="lp-preview"
        ref={dialog}
        aria-label={shot.alt}
        onClick={(e) => {
          if (e.currentTarget === e.target) dialog.current?.close();
        }}
      >
        <div>
          <strong>{tt(view.name)}</strong>
          <button aria-label={tt('showcase.close')} onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <div tabIndex={0} role="region" aria-label={tt(view.name)}>
          <Image src={source} unoptimized {...shot} alt={shot.alt} />
        </div>
      </dialog>
    </section>
  );
}
