import assert from 'node:assert/strict';
import test from 'node:test';
import { cueCacheKey, normalizeCueText } from '../src/lib/tts';

test('normalizeCueText collapses extra spaces', () => {
  assert.equal(normalizeCueText('  Masuk   reff\n'), 'Masuk reff');
});

test('cueCacheKey is stable for the same text after normalization', async () => {
  const base = { text: 'Masuk reff', languageCode: 'id-ID', voice: '', speakingRate: 1 };
  const a = await cueCacheKey(base);
  const b = await cueCacheKey({ ...base, text: '  Masuk   reff ' });
  const c = await cueCacheKey({ ...base, speakingRate: 1.1 });
  const d = await cueCacheKey({ ...base, voice: 'id-ID-Wavenet-A' });
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, d);
});
