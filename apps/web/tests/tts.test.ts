import assert from 'node:assert/strict';
import test from 'node:test';
import { cueCacheKey, normalizeCueText, synthesizeCue } from '../src/lib/tts';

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

const cue = { text: '  Masuk  reff ', languageCode: ' ', voice: ' ', speakingRate: 1 };

test('synthesize only valid text and use default voice and MP3 settings', async (t) => {
  t.mock.property(process, 'env', {
    NODE_ENV: 'test',
    NEXT_PUBLIC_API_URL: 'https://example.invalid/',
  });
  const request = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ audioBase64: 'YWJj' }),
  );
  for (const text of ['  ', 'a'.repeat(301)]) {
    await assert.rejects(synthesizeCue({ ...cue, text }), /Cue text/);
  }
  assert.equal(request.mock.callCount(), 0);
  assert.deepEqual(await synthesizeCue(cue), { base64: 'YWJj', mimeType: 'audio/mpeg' });
  const [url, opts] = request.mock.calls[0]!.arguments;
  assert.equal(url, 'https://example.invalid/tts');
  assert.deepEqual(JSON.parse(String(opts?.body)), {
    text: 'Masuk reff',
    languageCode: 'id-ID',
    speakingRate: 1,
  });
});

test('report server validation errors, missing audio and network failures', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('offline');
  });
  request.mock.mockImplementationOnce(async () =>
    Response.json({ message: ['Invalid', 'voice'] }, { status: 400 }),
  );
  await assert.rejects(synthesizeCue(cue), /Invalid voice/);
  request.mock.mockImplementationOnce(async () => Response.json({}));
  await assert.rejects(synthesizeCue(cue), /No audio/);
  await assert.rejects(synthesizeCue(cue), /Could not reach/);
});
