import { useGuide } from './hooks/useGuide';
import type { Lesson } from '@/content/tutorial/lessons';

export function LessonTitle({ lesson }: { lesson: Lesson }) {
  const { locale } = useGuide();
  return (
    <>
      {lesson.title[locale]}
      {lesson.video && (
        <small
          role="img"
          className="guide-video-time"
          aria-label={'Video ' + lesson.video.duration}
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
            <path d="M2 0.5 9 5 2 9.5Z" />
          </svg>
          {lesson.video.duration}
        </small>
      )}
    </>
  );
}
