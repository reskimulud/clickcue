import { lessons } from './lessons';

export const progressKey = 'clickcue.tutorial.read.v1';

export function readProgress(value: string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(value ?? '[]');
    if (Array.isArray(parsed))
      return lessons.map((item) => item.slug).filter((slug) => parsed.includes(slug));
  } catch {
    // Ignore malformed or outdated progress without affecting the project.
  }
  return [];
}
