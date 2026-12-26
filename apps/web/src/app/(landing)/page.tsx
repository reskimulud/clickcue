import localFont from 'next/font/local';
import LandingClient from '@/components/landing/LandingClient';
import './landing.css';

const inter = localFont({ src: '../fonts/inter.woff2', weight: '100 900' });

export default function LandingPage() {
  return <LandingClient fontClassName={inter.className} />;
}
