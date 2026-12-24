import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { getLocale } from '@/lib/i18n';

export const metadata: Metadata = {
  title: {
    default: 'ClickCue — click track & cue audio for in-ear monitoring',
    template: '%s · ClickCue',
  },
  description:
    'Create click tracks and cue TTS for in-ear monitoring musicians. No login, works offline, shareable .mcue files across devices.',
  applicationName: 'ClickCue',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg' },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'ClickCue' },
};

export const viewport: Viewport = {
  themeColor: '#0F172A',
  width: 'device-width',
  initialScale: 1,
};

// Set html lang attribute based on detected locale
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={getLocale()}>
      <body>{children}</body>
    </html>
  );
}
