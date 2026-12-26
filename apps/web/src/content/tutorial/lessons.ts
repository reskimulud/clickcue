import { gettingStarted } from './chapters/gettingStarted';
import { songArrangement } from './chapters/songArrangement';
import { clickTrack } from './chapters/clickTrack';
import { voiceCues } from './chapters/voiceCues';
import { referenceAudio } from './chapters/referenceAudio';
import { timeline } from './chapters/timeline';
import { mixer } from './chapters/mixer';
import { liveMode } from './chapters/liveMode';
import { projectFiles } from './chapters/projectFiles';
import { offline } from './chapters/offline';
import { troubleshooting } from './chapters/troubleshooting';

export type { Lesson } from './model';

export const chapters = [
  gettingStarted,
  songArrangement,
  clickTrack,
  voiceCues,
  referenceAudio,
  timeline,
  mixer,
  liveMode,
  projectFiles,
  offline,
  troubleshooting,
];

export const lessons = chapters.flatMap((chapter) => chapter.lessons);

export function searchLessons(query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return chapters.flatMap((chapter) =>
    chapter.lessons.filter((lesson) => {
      const text = [
        chapter.title,
        lesson.title,
        ...(lesson.video ? [lesson.video.title] : []),
        lesson.intro,
        ...lesson.steps.map((step) => step.text),
        lesson.tip,
      ]
        .flatMap((copy) => Object.values(copy))
        .join(' ')
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    }),
  );
}
