import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { tutorialMetadata } from '@/content/tutorial/social';
import { lessons } from '@/content/tutorial/lessons';
import { LessonArticle } from '@/components/tutorial/LessonArticle';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return lessons.map(({ slug }) => ({ slug }));
}

async function findLesson({ params }: Props) {
  const { slug } = await params;
  const lesson = lessons.find((item) => item.slug === slug);
  if (!lesson) notFound();
  return lesson;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return tutorialMetadata(await findLesson(props));
}

export default async function LessonPage(props: Props) {
  const lesson = await findLesson(props);
  return <LessonArticle slug={lesson.slug} />;
}
