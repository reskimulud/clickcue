import type { Metadata } from 'next';
import StudioClient from '@/components/StudioClient';

export const metadata: Metadata = {
  title: 'Studio',
  description: 'ClickCue click track and TTS cue editor.',
};

export default function StudioPage() {
  return <StudioClient />;
}
