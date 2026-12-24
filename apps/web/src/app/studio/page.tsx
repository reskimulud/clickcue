import type { Metadata } from 'next';
import StudioClient from '@/components/StudioClient';

export const metadata: Metadata = {
  title: 'Studio',
  description: 'Editor click track dan cue TTS ClickCue.',
};

export default function StudioPage() {
  return <StudioClient />;
}
