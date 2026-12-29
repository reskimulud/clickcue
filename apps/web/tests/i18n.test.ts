import assert from 'node:assert/strict';
import test from 'node:test';
import { LOCALES, translations, getLocale, getLanguageName, t } from '../src/lib/i18n';

test('t replaces placeholders and percent escapes per locale', () => {
  assert.equal(t('shared.backup', 'en', '$& %% %s'), 'Save “$& %% %s” as .mcue first');
  assert.equal(t('inspector.volume', 'en', 15), 'Volume cue (15%)');
  assert.equal(t('inspector.volume', 'id', 15), 'Volume cue (15%)');
  assert.equal(t('live.bar-beat', 'en', 2, 3), 'Bar 2 · Beat 3');
  assert.equal(t('live.bar-beat', 'id', 2, 3), 'Bar 2 · Ketuk 3');
});

test('t falls back to English then key', () => {
  assert.equal(t('__missing.key__', 'id'), '__missing.key__');
  assert.equal(t('nav.open-studio', 'id'), 'Buka Studio');
});

test('getLocale falls back to English outside a browser', () => {
  assert.deepEqual(LOCALES, ['en', 'id']);
  assert.equal(getLocale(), 'en');
  assert.equal(getLanguageName('id'), 'Bahasa Indonesia');
});

test('English and Indonesian messages have matching keys and format tokens', () => {
  const { en, id } = translations;
  assert.deepEqual(Object.keys(id).sort(), Object.keys(en).sort());
  for (const [key, text] of Object.entries(en)) {
    const translated = id[key as keyof typeof en];
    assert.ok(text.trim() && translated.trim(), key);
    assert.deepEqual(translated.match(/%[sd%]/g), text.match(/%[sd%]/g), key);
  }
});
