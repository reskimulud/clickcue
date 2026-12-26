'use client';

import { useRef, useState } from 'react';
import { useLocale } from '@/components/hooks/useLocale';
import LandingHeader from './LandingHeader';
import Hero from './Hero';
import Showcase from './Showcase';
import {
  Benefits,
  Features,
  Walkthrough,
  Faq,
  CallToAction,
  LandingFooter,
} from './LandingSections';

export default function LandingClient({ fontClassName }: { fontClassName: string }) {
  const { locale, changeLocale } = useLocale();
  const [videoKey, setVideoKey] = useState(0);
  const demo = useRef<{ stop: () => void }>(null);
  return (
    <div className={'landing ' + fontClassName} lang={locale}>
      <LandingHeader locale={locale} change={changeLocale} />
      <main>
        <Hero locale={locale} ref={demo} onPlay={() => setVideoKey((v) => v + 1)} />

        <Benefits locale={locale} />
        <Showcase locale={locale} />
        <Features locale={locale} />
        <Walkthrough locale={locale} videoKey={videoKey} onPlay={() => demo.current?.stop()} />
        <Faq locale={locale} />
        <CallToAction locale={locale} />
      </main>
      <LandingFooter locale={locale} />
    </div>
  );
}
