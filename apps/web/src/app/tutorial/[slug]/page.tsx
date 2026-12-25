import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { lessons } from '@/content/tutorial/lessons';
import { Article } from '@/components/tutorial/Guide';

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
  const lesson = await findLesson(props);
  return { title: lesson.title.en + ' · Tutorial', description: lesson.intro.en };
}

export default async function LessonPage(props: Props) {
  const lesson = await findLesson(props);
  return <Article slug={lesson.slug} />;
}
