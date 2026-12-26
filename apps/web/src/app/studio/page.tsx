import { pageMetadata } from '@/lib/social';
import StudioClient from '@/components/studio/StudioClient';
import './studio.css';

export const metadata = pageMetadata({
  path: '/studio',
  title: 'Studio · ClickCue',
  description:
    'Arrange song sections, set tempos, place voice cues on the beat and mix backing tracks in ClickCue Studio.',
  image: 'studio',
  alt: 'ClickCue Studio timeline with a click track, spoken cues and a drum waveform.',
});

export default function StudioPage() {
  return <StudioClient />;
}
