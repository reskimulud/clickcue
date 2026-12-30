import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { HttpException, Logger } from '@nestjs/common';
import { TtsService } from '../src/tts/tts.service.js';

const input = {
  text: 'Intro',
  languageCode: 'id-ID',
  voice: 'id-ID-Standard-A',
  speakingRate: 1.2,
};
const ip = '192.0.2.1';
const success = () => Response.json({ audioContent: 'YWJj' });

function setup(
  t: TestContext,
  env: NodeJS.ProcessEnv = {},
  respond: typeof fetch = async () => success(),
) {
  t.mock.property(process, 'env', { GOOGLE_TTS_API_KEY: 'test-only', ...env });
  for (const level of ['log', 'warn', 'error'] as const)
    t.mock.method(Logger.prototype, level, () => {});
  const request = t.mock.method(globalThis, 'fetch', respond);
  return { service: new TtsService(), request };
}
function status(expected: number) {
  return (error: unknown) => error instanceof HttpException && error.getStatus() === expected;
}

test('send normalized Google TTS parameters and return MP3 data', async (t) => {
  const { service, request } = setup(t);
  assert.deepEqual(await service.synthesize(input, ip), {
    audioBase64: 'YWJj',
    mimeType: 'audio/mpeg',
  });
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, 'https://texttospeech.googleapis.com/v1/text:synthesize?key=test-only');
  assert.equal(options?.method, 'POST');
  assert.deepEqual(JSON.parse(String(options?.body)), {
    input: { text: input.text },
    voice: { languageCode: input.languageCode, name: input.voice },
    audioConfig: { audioEncoding: 'MP3', speakingRate: input.speakingRate },
  });
  await service.synthesize({ ...input, voice: '' }, ip);
  assert.deepEqual(JSON.parse(String(request.mock.calls[1].arguments[1]?.body)).voice, {
    languageCode: input.languageCode,
  });
});

test('missing API key returns 503 before any network call', async (t) => {
  const { service, request } = setup(t, { GOOGLE_TTS_API_KEY: '' });
  await assert.rejects(service.synthesize(input, ip), status(503));
  assert.equal(request.mock.callCount(), 0);
});

test('limit per IP, then reset in the next time window', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const { service, request } = setup(t, { TTS_RATE_LIMIT: '1', TTS_RATE_WINDOW_SECONDS: '60' });
  await service.synthesize(input, ip);
  await assert.rejects(service.synthesize(input, ip), status(429));
  await service.synthesize(input, '192.0.2.2');
  t.mock.timers.tick(60000);
  await service.synthesize(input, ip);
  assert.equal(request.mock.callCount(), 3);
});

test('daily character budget is shared across IPs and resets at UTC midnight', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1, 23, 59, 59) });
  const { service, request } = setup(t, { TTS_DAILY_CHAR_LIMIT: '5' });
  await service.synthesize(input, ip);
  await assert.rejects(service.synthesize(input, '192.0.2.2'), status(429));
  t.mock.timers.tick(1000);
  await service.synthesize(input, ip);
  assert.equal(request.mock.callCount(), 2);
});

for (const [name, respond] of Object.entries({
  'network failure': async () => {
    throw new Error('network');
  },
  'rejected request': async () => new Response('unavailable', { status: 503 }),
  'missing audio': async () => Response.json({}),
})) {
  test('map ' + name + ' from Google to 502', async (t) => {
    const { service } = setup(t, {}, respond);
    await assert.rejects(service.synthesize(input, ip), status(502));
  });
}

const redis = {
  UPSTASH_REDIS_REST_URL: 'https://redis.invalid/',
  UPSTASH_REDIS_REST_TOKEN: 'test-only',
};
test('set expiry for each new Redis counter before requesting audio', async (t) => {
  const commands: unknown[] = [];
  const { service } = setup(t, redis, async (url, options) => {
    if (url !== 'https://redis.invalid') return success();
    const command = JSON.parse(String(options?.body));
    commands.push(command);
    return Response.json({ result: command[0] === 'INCRBY' ? input.text.length : 1 });
  });
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  await service.synthesize(input, ip);
  assert.deepEqual(commands, [
    ['INCR', 'cc:rl:192.0.2.1:0'],
    ['EXPIRE', 'cc:rl:192.0.2.1:0', 1200],
    ['INCRBY', 'cc:budget:1970-01-01', 5],
    ['EXPIRE', 'cc:budget:1970-01-01', 172800],
  ]);
});

for (const counter of ['INCR', 'INCRBY']) {
  test('stop before synthesis when Redis fails on ' + counter, async (t) => {
    const { service, request } = setup(t, redis, async (_, options) => {
      const [command] = JSON.parse(String(options?.body));
      if (command !== counter) return Response.json({ result: 2 });
      return counter === 'INCR'
        ? new Response(null, { status: 500 })
        : Response.json({ error: 'counter unavailable' });
    });
    await assert.rejects(service.synthesize(input, ip), status(503));
    assert.ok(request.mock.calls.every((call) => call.arguments[0] === 'https://redis.invalid'));
  });
}

for (const backend of ['memory', 'redis']) {
  function shared(t: TestContext, env: NodeJS.ProcessEnv) {
    const counters = new Map<string, number>();
    const sent: string[] = [];
    const { service } = setup(
      t,
      { ...(backend === 'redis' ? redis : {}), ...env },
      async (url, init) => {
        const body = JSON.parse(String(init?.body));
        if (url === 'https://redis.invalid') {
          const [command, key, amount] = body;
          if (command === 'EXPIRE') return Response.json({ result: 1 });
          const result = (counters.get(key) ?? 0) + (command === 'INCR' ? 1 : amount);
          counters.set(key, result);
          return Response.json({ result });
        }
        sent.push(body.input.text);
        if (body.input.text === 'Again' && sent.length === 2)
          return new Response(null, { status: 500 });
        return success();
      },
    );
    return { service, sent };
  }

  test(
    backend + ' limits Studio and assistant batches against one daily balance under contention',
    async (t) => {
      const { service, sent } = shared(t, { TTS_DAILY_CHAR_LIMIT: '10' });
      const results = await Promise.allSettled([
        service.synthesize(input, ip),
        service.synthesizeAssistant([input, input], 'opaque'),
      ]);
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
      const denied = results.find((r) => r.status === 'rejected');
      assert.ok(denied && status(429)(denied.reason));
      if (sent.length === 1) await service.synthesizeAssistant([input], 'opaque');
      assert.equal(sent.length, 2);
      await assert.rejects(service.synthesize(input, ip), status(429));
      assert.equal(sent.length, 2);
    },
  );

  test(
    backend +
      ' charges provider failures, retries missing speech and limits assistant traffic separately',
    async (t) => {
      t.mock.timers.enable({ apis: ['Date'], now: 1000 });
      const { service, sent } = shared(t, {
        TTS_DAILY_CHAR_LIMIT: '20',
        MCP_SPEECH_RATE_LIMIT: '1',
      });
      const again = { ...input, text: 'Again' };
      const batch = await service.synthesizeAssistant([input, again], 'owner');
      assert.deepEqual(
        batch.map((result) => result.status),
        ['fulfilled', 'rejected'],
      );
      await assert.rejects(service.synthesizeAssistant([again], 'owner'), status(429));
      await service.synthesize(input, ip);
      t.mock.timers.tick(60000);
      assert.equal((await service.synthesizeAssistant([again], 'owner'))[0].status, 'fulfilled');
      await assert.rejects(service.synthesize(input, ip), status(429));
      assert.deepEqual(sent, ['Intro', 'Again', 'Intro', 'Again']);
    },
  );
}

test('invalid Redis counts stop an assistant batch before Google', async (t) => {
  const { service, request } = setup(t, redis, async () => Response.json({ result: null }));
  await assert.rejects(service.synthesizeAssistant([input], 'opaque'), status(503));
  assert.equal(request.mock.callCount(), 1);
});
