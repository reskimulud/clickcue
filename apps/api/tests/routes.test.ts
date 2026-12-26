import assert from 'node:assert/strict';
import test from 'node:test';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module.js';

test('Fastify exposes health and validates cues before synthesis', async (t) => {
  t.mock.property(process, 'env', { GOOGLE_TTS_API_KEY: 'test-only' });
  const request = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ audioContent: 'YWJj' }),
  );
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
    logger: false,
    abortOnError: false,
  });
  t.after(() => app.close());
  await app.init();

  const health = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(health.statusCode, 200);
  assert.deepEqual(health.json(), { ok: true, service: 'clickcue-api' });

  const post = (text: string) => app.inject({ method: 'POST', url: '/tts', payload: { text } });
  const invalid = await post('  ');
  assert.equal(invalid.statusCode, 400);
  assert.equal(request.mock.callCount(), 0);
  const valid = await post('  Masuk   reff ');
  assert.equal(valid.statusCode, 200);
  assert.deepEqual(valid.json(), { audioBase64: 'YWJj', mimeType: 'audio/mpeg' });
  assert.equal(request.mock.callCount(), 1);
  assert.deepEqual(JSON.parse(String(request.mock.calls[0].arguments[1]?.body)).input, {
    text: 'Masuk reff',
  });
});
