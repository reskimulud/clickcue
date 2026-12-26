import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chapters, lessons, searchLessons } from '../src/content/tutorial/lessons';
import { screenshots, type Shot } from '../src/content/tutorial/screenshots';
import { readProgress } from '../src/content/tutorial/progress';
import { LOCALES, type Locale } from '../src/lib/i18n';

function checkCopy(copy: Record<Locale, string>) {
  for (const locale of LOCALES) {
    assert.ok(copy[locale].trim());
    assert.equal(copy[locale].split('**').length % 2, 1, 'Unclosed emphasis in ' + copy[locale]);
  }
}

test('the tutorial has unique routes and complete bilingual lessons', () => {
  assert.ok(lessons.length >= 25);
  assert.equal(new Set(lessons.map((item) => item.slug)).size, lessons.length);
  for (const chapter of chapters) {
    checkCopy(chapter.title);
    assert.ok(chapter.lessons.length);
    for (const lesson of chapter.lessons) {
      assert.match(lesson.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
      for (const copy of [lesson.title, lesson.intro, lesson.tip]) checkCopy(copy);
      assert.ok(lesson.steps.length >= 2);
      assert.ok(
        lesson.steps.some((step) => step.image),
        lesson.slug,
      );
      for (const step of lesson.steps) checkCopy(step.text);
    }
  }
});

test('tutorial episodes link to the matching lesson', () => {
  const expected = {
    introduction: 'TgmipOsaVGs',
    'manage-sections': 'rqpuAFK70kg',
    'click-track': 'C0TVZGen5kU',
    'voice-cues': 'f7vmdm9bOXs',
    'reference-audio': '7w2y7Ad_zFM',
    'sync-and-offset': 'QxnoHMWl3DM',
    mixer: 'k2tuJtyF2VM',
    'live-mode': 'DHEOhMIwjis',
    'save-and-open': 'CnVI4EbVQX0',
    'keyboard-shortcuts': 'SmbNKt55EmM',
  };
  const videoFor = (slug: string) => lessons.find((lesson) => lesson.slug === slug)?.video;
  for (const [slug, id] of Object.entries(expected)) {
    assert.equal(videoFor(slug)?.youtubeId, id, slug);
  }
  const troubleshooting = videoFor('troubleshooting');
  assert.ok(troubleshooting);
  if (troubleshooting.youtubeId === expected['keyboard-shortcuts']) {
    assert.deepEqual(troubleshooting, {
      ...videoFor('keyboard-shortcuts'),
      poster: 'keyboard-shortcuts',
    });
  } else {
    assert.equal(troubleshooting.duration, '2:37');
    assert.equal(troubleshooting.poster, undefined);
  }
});

test('lesson videos have a YouTube ID, searchable titles, duration and a local poster', () => {
  const videos = lessons.filter((lesson) => lesson.video);
  for (const lesson of videos) {
    const video = lesson.video!;
    assert.match(video.youtubeId, /^[\w-]{11}$/);
    assert.match(video.duration, /^\d+:[0-5]\d$/);
    checkCopy(video.title);
    for (const locale of LOCALES) {
      assert.ok(searchLessons(video.title[locale]).includes(lesson));
    }
    const poster = readFileSync(
      new URL(`../public/tutorial/posters/${video.poster ?? lesson.slug}.webp`, import.meta.url),
    );
    assert.equal(poster.toString('ascii', 8, 12), 'WEBP');
  }
});

test('all tutorial screenshots have localized captions and WebP assets', () => {
  const used = new Set<Shot>(['studio']);
  for (const lesson of lessons)
    for (const step of lesson.steps) if (step.image) used.add(step.image);
  assert.deepEqual([...used].sort(), Object.keys(screenshots).sort());
  for (const key of used)
    for (const locale of LOCALES) {
      const shot = screenshots[key][locale];
      assert.ok(shot.alt.trim() && shot.width > 0 && shot.height > 0);
      const file = readFileSync(
        new URL('../public/tutorial/screenshots/' + locale + '/' + key + '.webp', import.meta.url),
      );
      assert.equal(file.toString('ascii', 0, 4), 'RIFF');
      assert.equal(file.toString('ascii', 8, 12), 'WEBP');
    }
});

test('lesson search matches English and Indonesian titles, chapters and body text', () => {
  for (const lesson of lessons)
    for (const lang of LOCALES) {
      assert.ok(searchLessons(lesson.title[lang]).includes(lesson));
    }
  for (const query of ['  REFERENCE audio ', 'audio referensi', 'rekaman WAV', 'fingerprint']) {
    assert.ok(
      searchLessons(query).some(
        (item) => item.slug === 'reference-audio' || item.slug === 'reconnect-audio',
      ),
    );
  }
  assert.deepEqual(searchLessons('zzmissing'), []);
});

test('progress restores valid lesson slugs once regardless of language', () => {
  assert.deepEqual(readProgress('["mixer","mixer","obsolete",123]'), ['mixer']);
  for (const invalid of [null, '{', 'null', '{}']) assert.deepEqual(readProgress(invalid), []);
});
