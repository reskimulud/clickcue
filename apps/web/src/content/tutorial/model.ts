import type { Locale } from '../../lib/i18n';
import type { Shot } from './screenshots';

export const pair = (en: string, id: string) => ({ en, id });
type Copy = Record<Locale, string>;
type Step = { text: Copy; image?: Shot };
export const step = (en: string, id: string, image?: Shot): Step => ({ text: pair(en, id), image });

export type Lesson = {
  slug: string;
  title: Copy;
  intro: Copy;
  steps: Step[];
  tip: Copy;
  important?: boolean;
  video?: { youtubeId: string; title: Copy; duration: string; poster?: string };
};

export type Chapter = { title: Copy; lessons: Lesson[] };
