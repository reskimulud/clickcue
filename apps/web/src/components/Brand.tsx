import Link from 'next/link';
import { t, type Locale } from '@/lib/i18n';

export default function Brand({ locale }: { locale: Locale }) {
  return (
    <Link href="/" className="brand" aria-label={t('aria.home', locale)}>
      <span className="brand-mark" aria-hidden="true" />
      <span className="brand-wordmark">
        Click<span>Cue</span>
      </span>
    </Link>
  );
}
