import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'ClickCue — click track & cue suara untuk in-ear monitoring',
    template: '%s · ClickCue',
  },
  description:
    'Buat click track dan cue TTS untuk in-ear monitoring musisi. Tanpa login, jalan offline, file .mcue bisa dibagi ke perangkat lain.',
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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
