import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { lessons } from '../src/content/tutorial/lessons';
import { tutorialMetadata } from '../src/content/tutorial/social';

test('tutorial pages share their own title, description and canonical URL', () => {
  for (const lesson of [undefined, ...lessons]) {
    const { openGraph, twitter, alternates } = tutorialMetadata(lesson);
    const path = lesson ? '/tutorial/' + lesson.slug : '/tutorial';
    assert.equal(openGraph.url, path);
    assert.equal(alternates.canonical, path);
    assert.equal(openGraph.type, lesson ? 'article' : 'website');
    assert.ok(openGraph.title.includes(lesson?.title.en ?? 'Tutorial'));
    if (lesson) assert.equal(openGraph.description, lesson.intro.en);
    assert.equal(twitter.card, 'summary_large_image');
    assert.equal(twitter.title, openGraph.title);
    assert.equal(twitter.description, openGraph.description);
    assert.deepEqual(twitter.images, openGraph.images);
  }
});

test('each tutorial preview has a matching local poster independent of video playback', () => {
  for (const lesson of [undefined, ...lessons]) {
    const [image] = tutorialMetadata(lesson).openGraph.images;
    const slug = lesson?.slug ?? 'introduction';
    const poster = image.url.match(/^\/og\/tutorial\/([\w-]+)\.jpg$/)?.[1];
    assert.ok(poster, slug);
    if (!lesson || lesson.video) assert.equal(poster, slug);
    assert.ok(existsSync(new URL('../public' + image.url, import.meta.url)), slug);
    assert.ok(
      existsSync(new URL(`../public/tutorial/posters/${poster}.webp`, import.meta.url)),
      slug,
    );
    assert.ok(image.alt && !image.alt.includes('undefined'));
    assert.equal(image.width, 1200);
    assert.equal(image.height, 630);
  }
});
