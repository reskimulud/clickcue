import assert from 'node:assert/strict';
import test from 'node:test';
import {
  exceedsBudget,
  MAX_TEXT_CHARS,
  normalizeText,
  validateTtsInput,
} from '../src/tts/limits.js';

test('normalizeText collapses extra spaces', () => {
  assert.equal(normalizeText('  Reff   terakhir \n'), 'Reff terakhir');
});

test('valid cue defaults to id-ID and rate 1', () => {
  const result = validateTtsInput({ text: 'Masuk reff' });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.value, {
      text: 'Masuk reff',
      languageCode: 'id-ID',
      voice: '',
      speakingRate: 1,
    });
  }
});

test('rejects empty text, overly long text, and non-object payloads', () => {
  assert.equal(validateTtsInput({ text: '   ' }).ok, false);
  assert.equal(validateTtsInput(null).ok, false);
  assert.equal(validateTtsInput({ text: 'a'.repeat(MAX_TEXT_CHARS + 1) }).ok, false);
  assert.equal(validateTtsInput({ text: 'ok' }).ok, true);
});

test('rejects odd language or voice and clamps speakingRate', () => {
  assert.equal(validateTtsInput({ text: 'ok', languageCode: 'ID!!' }).ok, false);
  assert.equal(validateTtsInput({ text: 'ok', voice: 'id-ID WaveNet' }).ok, false);
  assert.equal(validateTtsInput({ text: 'ok', voice: 'id-ID-Wavenet-A' }).ok, true);
  const clamped = validateTtsInput({ text: 'ok', speakingRate: 9 });
  assert.equal(clamped.ok && clamped.value.speakingRate, 1.5);
});

test('budget is exceeded only when above limit', () => {
  assert.equal(exceedsBudget(200_000, 200_000), false);
  assert.equal(exceedsBudget(200_001, 200_000), true);
});
