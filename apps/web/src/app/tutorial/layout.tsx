import type { ReactNode } from 'react';
import TutorialShell from '@/components/tutorial/TutorialShell';
import './tutorial.css';

export default function TutorialLayout({ children }: { children: ReactNode }) {
  return <TutorialShell>{children}</TutorialShell>;
}
