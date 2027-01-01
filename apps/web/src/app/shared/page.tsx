import type { Metadata } from 'next';
import SharedPageContent from '@/components/sharing/SharedPageContent';
import './shared.css';

export const metadata: Metadata = {
  title: 'Shared song · ClickCue',
  description: 'Open a read-only song and save your own copy in ClickCue.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  alternates: { canonical: '/shared' },
};

export default function SharedPage() {
  return <SharedPageContent />;
}
