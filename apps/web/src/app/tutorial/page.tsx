import type { Metadata } from 'next';
import { TutorialHome } from '@/components/tutorial/Guide';

export const metadata: Metadata = {
  title: 'Tutorial',
  description:
    'Learn ClickCue in English or Bahasa Indonesia. Follow illustrated lessons on click tracks, voice cues, backing tracks and live performance.',
};

export default function TutorialPage() {
  return <TutorialHome />;
}
