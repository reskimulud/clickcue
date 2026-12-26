import type { Metadata } from 'next';

type Preview = {
  path: string;
  title: string;
  description: string;
  image: string;
  alt: string;
  type?: 'website' | 'article';
};

export function pageMetadata({ path, title, description, image, alt, type = 'website' }: Preview) {
  const images = [{ url: `/og/${image}.jpg`, width: 1200, height: 630, type: 'image/jpeg', alt }];
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type, siteName: 'ClickCue', title, description, url: path, images },
    twitter: { card: 'summary_large_image', title, description, images },
  } satisfies Metadata;
}
