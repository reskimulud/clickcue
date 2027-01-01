import type { Metadata } from 'next';
import ConnectPage from '@/components/assistants/ConnectPage';
import './connect.css';

export const metadata: Metadata = {
  title: 'Connect an assistant · ClickCue',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  alternates: { canonical: '/assistant/connect' },
};

export default function Page() {
  return <ConnectPage />;
}
