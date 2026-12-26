import { tutorialMetadata } from '@/content/tutorial/social';
import { TutorialHome } from '@/components/tutorial/Guide';

export const metadata = tutorialMetadata();

export default function TutorialPage() {
  return <TutorialHome />;
}
