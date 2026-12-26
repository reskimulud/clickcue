import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { demo, demoMix } from '../src/components/landing/demo';
import { benefits, faq, features, steps, views } from '../src/components/landing/content';
import { parseMcue } from '../src/lib/mcue';
import { buildTimeline } from '../src/lib/timeline';
import { LOCALES, t } from '../src/lib/i18n';

const asset = (path: string) => readFileSync(new URL('../public' + path, import.meta.url));
const {
  project: { song },
  audio,
} = parseMcue(asset(demo.project));

test('the demo timeline matches Sound Check, including the two pre-rendered cues', () => {
  const timeline = buildTimeline(song);
  assert.equal(song.title, demo.title);
  assert.equal(timeline.duration, demo.duration);
  assert.equal(timeline.clicks.length, demo.beats);
  assert.deepEqual(
    timeline.spans.map((s) => s.section.name),
    demo.sections,
  );
  for (const { section, duration } of timeline.spans) {
    assert.equal(duration, demo.duration / demo.sections.length);
    assert.equal(section.bpm, demo.tempo);
    assert.equal(section.beatsPerBar + '/' + section.beatUnit, demo.meter);
  }
  assert.deepEqual(
    timeline.cues.map(({ time, cue }) => ({ time, text: cue.text })),
    demo.cues,
  );
  for (const { cue } of timeline.cues) {
    assert.ok(cue.audioKey && audio[cue.audioKey]?.base64);
    assert.equal(audio[cue.audioKey].mimeType, 'audio/mpeg');
  }
});

test('the demo loads the original drum recording and scales each channel equally', () => {
  const bytes = asset(demo.wav);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  assert.equal(song.references.length, 1);
  const drums = song.references[0]!;
  assert.equal(drums.sha256, sha256);
  assert.equal(drums.size, bytes.length);
  const mix = demoMix(song, { click: true, cue: false, drums: true });
  assert.deepEqual(mix.muted, { click: true, cue: false, references: { [sha256]: true } });
  const ratio = mix.cueGain / song.cueGain;
  assert.ok(ratio > 0 && ratio < 1);
  assert.equal(mix.clickGain, ratio * song.clickGain);
  assert.equal(mix.referenceGains[sha256], ratio * drums.gain);
});

test('landing content and Studio previews are available in both languages', () => {
  const keys = [
    ...views.flatMap(({ name, detail }) => [name, detail]),
    ...benefits.map(([, label]) => label),
    ...features.flatMap(({ title, description }) => [title, description]),
    ...faq.flat(),
    ...steps.flat(),
    'hero.kicker',
    'hero.beat',
    'hero.cue',
    'hero.lead',
    'demo.play',
    'demo.stop',
    'demo.replay',
    'demo.mute',
    'demo.unmute',
    'demo.loading',
    'demo.error',
    'demo.hint',
  ];
  for (const locale of LOCALES) {
    for (const key of keys) assert.notEqual(t(key, locale), key);
    for (const { image } of views) {
      assert.ok(asset('/tutorial/screenshots/' + locale + '/' + image + '.webp').length);
    }
  }
});
