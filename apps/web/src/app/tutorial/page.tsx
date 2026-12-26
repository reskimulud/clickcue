import { tutorialMetadata } from '@/content/tutorial/social';
import { TutorialHome } from '@/components/tutorial/TutorialHome';

export const metadata = tutorialMetadata();

export default function TutorialPage() {
  return <TutorialHome />;
}
