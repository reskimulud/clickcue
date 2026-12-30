import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { HttpException } from '@nestjs/common';
import type { AccountDatabase } from '../src/accounts/account-database.js';
import { toCloudSong } from '../src/contracts/song.js';
import { DraftService } from '../src/mcp/draft.service.js';
import { SpeechService } from '../src/mcp/speech.service.js';
import { requests } from '../src/mcp/speech.model.js';
import type { TtsService } from '../src/tts/tts.service.js';
import { attempt, mp3 } from './song-fixture.js';

const grant = {
  id: 'grant',
  userId: 'owner',
  clientId: 'app',
  name: 'Client',
  projects: ['song'],
  drafts: true,
  speech: true,
};
const lines = [{ text: 'Hello', language: 'en-US' }];
const input = { song: 'song', lines };

function setup(t: TestContext) {
  t.mock.property(process, 'env', { MCP_DRAFTS_ENABLED: 'true', MCP_SPEECH_ENABLED: 'true' });
  const content = attempt();
  const state = { head: 'head', revoked: false, limited: false, invalid: false, denied: 0 };
  const cached: { key: string; milliseconds: number; claim: string | null }[] = [];
  const refund = t.mock.fn();
  const release = t.mock.fn();
  const client = {
    $transaction: (work: ((tx: unknown) => unknown) | unknown[]) =>
      Array.isArray(work) ? Promise.all(work) : work(client),
    $queryRaw: () => [{ head: state.head }],
    project: { findFirst: () => ({ head: 'head' }) },
    revision: { findUnique: () => ({ schema: 1, content }) },
    assistant: {
      updateManyAndReturn: () => (state.revoked || state.limited ? [] : [{ characters: 5 }]),
      findFirst: () => (state.revoked ? null : { characters: 4999 }),
      updateMany: refund,
    },
    draftSpeech: {
      findMany: () => cached,
      deleteMany: release,
      createMany: () => undefined,
      updateMany: ({
        where,
        data,
      }: {
        where: { key: string };
        data: { milliseconds: number; claim: null };
      }) => {
        cached.push({ key: where.key, milliseconds: data.milliseconds, claim: data.claim });
        return { count: 1 };
      },
    },
  };
  const store = { required: { client, secret: 'fixture' } } as unknown as AccountDatabase;
  const synthesizeAssistant = t.mock.fn(async () => {
    if (state.denied) throw new HttpException('private', state.denied);
    return [{ status: 'fulfilled', value: { audioBase64: state.invalid ? 'AAAA' : mp3() } }];
  });
  const speech = new SpeechService(store, new DraftService(store), {
    synthesizeAssistant,
  } as unknown as TtsService);
  return {
    state,
    run: () => speech.generate(grant, input),
    cached,
    refund,
    release,
    synthesizeAssistant,
  };
}

test('a stale head, revoked access, a full connection or a busy key stops paid work', async (t) => {
  const { state, run, cached, synthesizeAssistant } = setup(t);
  state.head = 'new';
  await assert.rejects(run(), { code: 'SONG_CHANGED' });
  state.head = 'head';
  state.revoked = true;
  await assert.rejects(run(), { code: 'SPEECH_NOT_ALLOWED' });
  state.revoked = false;
  state.limited = true;
  await assert.rejects(run(), { code: 'SPEECH_LIMIT', charactersLeft: 1 });
  cached.push({ key: 'key', milliseconds: 0, claim: 'active' });
  await assert.rejects(run(), { code: 'SPEECH_BUSY' });
  process.env.MCP_SPEECH_ENABLED = 'false';
  await assert.rejects(run(), { code: 'SPEECH_NOT_ALLOWED' });
  assert.equal(synthesizeAssistant.mock.callCount(), 0);
});

test('preflight failures restore the grant and release exactly the reserved batch', async (t) => {
  const { state, run, refund, release } = setup(t);
  for (const status of [429, 503]) {
    state.denied = status;
    await assert.rejects(run(), {
      code: status === 429 ? 'SPEECH_THROTTLED' : 'SPEECH_UNAVAILABLE',
      charactersLeft: 5000,
    });
    assert.deepEqual(refund.mock.calls.at(-1)?.arguments, [
      { where: { id: 'grant' }, data: { characters: { decrement: 5 } } },
    ]);
  }
  assert.equal(refund.mock.callCount(), 2);
  assert.equal(release.mock.callCount(), 4);
});

test('invalid MP3s stay billable, a retry saves the MP3 and later calls reuse the duration', async (t) => {
  const { state, run, cached, refund, synthesizeAssistant } = setup(t);
  state.invalid = true;
  await assert.rejects(run(), { code: 'SPEECH_UNAVAILABLE', charactersLeft: 4995 });
  assert.equal(refund.mock.callCount(), 0);
  assert.deepEqual(cached, []);
  state.invalid = false;
  const first = await run();
  assert.deepEqual(first.lines, [{ text: 'Hello', seconds: 0.024 }]);
  assert.deepEqual(await run(), first);
  assert.equal(synthesizeAssistant.mock.callCount(), 2);
});

test('an opaque clip key cannot claim a hit for a different voice signature', () => {
  const [{ key }] = requests(toCloudSong(attempt().song, {}).song, lines, new Map());
  const { song, clips } = attempt('', { [key]: 'a'.repeat(64) });
  assert.equal(
    requests(toCloudSong(song, clips).song, lines, new Map([[key, 600]]))[0].duration,
    undefined,
  );
});
