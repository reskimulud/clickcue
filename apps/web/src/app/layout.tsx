import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { pageMetadata } from '@/lib/social';
import { getLocale } from '@/lib/i18n';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  ...pageMetadata({
    path: '/',
    title: 'ClickCue — Click tracks and voice cues for in-ear monitoring',
    description:
      'Build click tracks, add spoken cues and rehearse with your own backing tracks in the browser. Try a 24-second demo without signing in.',
    image: 'home',
    alt: 'ClickCue — Stay on beat. Never miss a cue. Pink and blue in-ear monitors.',
  }),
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
