import Link from 'next/link';
import Brand from '@/components/Brand';
import LessonVideo from '@/components/LessonVideo';
import { introductionVideo } from '@/content/tutorial/introductionVideo';
import FeatureArt from './FeatureArt';
import { benefits, faq, features, steps } from './content';
import { t, type Locale } from '@/lib/i18n';
import Icon from './Icon';

type SectionProps = { locale: Locale };

export function Benefits({ locale }: SectionProps) {
  return (
    <ul className="lp-width lp-benefits" aria-label={t('aria.highlights', locale)}>
      {benefits.map(([icon, label]) => (
        <li key={icon}>
          <Icon name={icon} size={21} />
          {t(label, locale)}
        </li>
      ))}
    </ul>
  );
}

export function Features({ locale }: SectionProps) {
  return (
    <section id="fitur" className="lp-section lp-width lp-features">
      <div className="lp-kicker">{t('nav.features', locale)}</div>
      <h2>{t('features.heading', locale)}</h2>
      <div className="lp-cards">
        {features.map((feature) => (
          <article key={feature.icon}>
            <h3>{t(feature.title, locale)}</h3>
            <p>{t(feature.description, locale)}</p>
            <div className="lp-art" aria-hidden="true">
              <FeatureArt icon={feature.icon} />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Walkthrough({
  locale,
  videoKey,
  onPlay,
}: SectionProps & { videoKey: number; onPlay: () => void }) {
  return (
    <section id="cara-kerja" className="lp-width lp-section lp-learn">
      <div>
        <div className="lp-kicker">{t('nav.how-it-works', locale)}</div>
        <h2>{t('steps.heading', locale)}</h2>
        <ol>
          {steps.map(([title, detail], index) => (
            <li key={title}>
              <span>0{index + 1}</span>
              <div>
                <h3>{t(title, locale)}</h3>
                <p>{t(detail, locale)}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link href="/tutorial">
          {t('steps.tutorial', locale)}
          <Icon name="arrow" size={18} />
        </Link>
      </div>
      <LessonVideo
        key={videoKey}
        locale={locale}
        video={introductionVideo}
        slug="introduction"
        onPlay={onPlay}
      />
    </section>
  );
}

export function Faq({ locale }: SectionProps) {
  return (
    <section className="lp-section lp-width lp-faq" id="faq">
      <div>
        <div className="lp-kicker">FAQ</div>
        <h2>{t('faq.heading', locale)}</h2>
      </div>
      <div>
        {faq.map(([title, body]) => (
          <details key={title}>
            <summary>{t(title, locale)}</summary>
            <p>{t(body, locale)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function CallToAction({ locale }: SectionProps) {
  return (
    <section className="lp-section lp-end">
      <div className="lp-width">
        <h2>{t('cta.heading', locale)}</h2>
        <p>{t('cta.body', locale)}</p>
        <Link className="lp-button lp-primary" href="/studio">
          {t('nav.open-studio', locale)}
          <Icon name="arrow" size={19} />
        </Link>
      </div>
    </section>
  );
}

export function LandingFooter({ locale }: SectionProps) {
  return (
    <footer className="lp-width lp-footer">
      <Brand locale={locale} />
      <span>{t('footer.source', locale)} · MIT</span>
      <Link href="/studio">Studio</Link>
      <Link href="/tutorial">{t('nav.tutorial', locale)}</Link>
      <a href="https://github.com/reskimulud/clickcue">
        GitHub <Icon name="external" size={15} />
      </a>
    </footer>
  );
}
