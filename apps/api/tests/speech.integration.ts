import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setup } from './mcp-fixture.js';
import { attempt, mp3 } from './song-fixture.js';
import { speechLifetime } from '../src/mcp/speech.model.js';

const words = (text: string) => ({ text, language: 'id-ID' });
const line = words('Bridge');
const audio = mp3(384 * 50); // 1.2 seconds
const success = () => Response.json({ audioContent: audio });

async function connect(
  t: TestContext,
  speak: (text: string) => Response | Promise<Response> = success,
) {
  const ctx = await setup(t, true);
  const { assistant, id, a, b, other, db } = ctx;
  await b.login(other);
  process.env.MCP_SPEECH_ENABLED = 'true';
  const bot = assistant();
  await bot.connect(a, [id], true, true);
  const calls: unknown[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://texttospeech.googleapis.com/v1/text:synthesize?key=fixture-only');
    const body = JSON.parse(String(init.body));
    calls.push(body);
    return speak(body.input.text);
  });
  const { head: version } = await db.project.findUniqueOrThrow({ where: { id } });
  const run = (lines: unknown[] = [line]) => bot.call('generate_speech', { song: id, lines });
  const where = { projectId: id };
  return { ...ctx, bot, version, calls, run, where };
}

test('speech requires both choices, validates every line and leaves draft and Studio voice independent', async (t) => {
  const { bot, run, id, calls, peer, assistant, a } = await connect(t);
  const names = async () => (await bot.listTools()).tools.map((tool) => tool.name);
  assert.ok((await names()).includes('generate_speech'));
  for (const lines of [
    [],
    Array(21).fill(line),
    [line, words(' ')],
    [{ ...line, voice: 'custom' }],
    [words('x'.repeat(301))],
  ]) {
    assert.equal((await run(lines)).error, 'REFUSED');
  }
  assert.equal((await run([line, { ...line, cue: 'unknown' }])).error, 'UNKNOWN_CUE');
  assert.equal(
    (await bot.call('generate_speech', { song: 'hidden', lines: [line] })).error,
    'SONG_NOT_FOUND',
  );
  const noVoice = assistant();
  await noVoice.connect(a, [id], true);
  await assert.rejects(noVoice.call('generate_speech', { song: id, lines: [line] }));
  process.env.MCP_SPEECH_ENABLED = 'false';
  assert.deepEqual(await names(), ['list_songs', 'read_song', 'propose_changes']);
  await assert.rejects(run());
  assert.equal(calls.length, 0);
  const ordinary = await peer.inject({ method: 'POST', url: '/tts', payload: { text: 'Studio' } });
  assert.equal(ordinary.statusCode, 200);
  assert.equal(calls.length, 1);
  process.env.MCP_SPEECH_ENABLED = 'true';
  process.env.MCP_DRAFTS_ENABLED = 'false';
  assert.deepEqual(await names(), ['list_songs', 'read_song']);
});

test('only failed texts are retried and identical normalized words are charged once', async (t) => {
  let fail = true;
  const { run, calls, db, where } = await connect(t, (text) =>
    text === 'Again' && fail ? Response.json({ error: 'private' }, { status: 500 }) : success(),
  );
  const lines = [line, words('  Bridge '), words('Again')];
  assert.deepEqual(await run(lines), { error: 'SPEECH_UNAVAILABLE', charactersLeft: 4989 });
  assert.equal(await db.draftSpeech.count({ where }), 1);
  fail = false;
  assert.deepEqual(await run(lines), {
    charactersLeft: 4984,
    lines: lines.map(({ text }) => ({ text, seconds: 1.2 })),
  });
  assert.equal((await run()).charactersLeft, 4984);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[0], {
    input: { text: 'Bridge' },
    voice: { languageCode: 'id-ID' },
    audioConfig: { audioEncoding: 'MP3', speakingRate: 1 },
  });
  assert.deepEqual(calls[1], calls[2]);
});

test(
  'concurrent requests share 5000 characters and duplicate in-flight work never reaches Google twice',
  { timeout: 15000 },
  async (t) => {
    let release!: () => void;
    let notify!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const started = new Promise<void>((resolve) => {
      notify = resolve;
    });
    const { run, db, a, calls } = await connect(t, async () => {
      notify();
      await gate;
      return success();
    });
    t.after(() => release());
    const [grant] = (await a.send('/assistants')).json();
    const where = { id: grant.id };
    await db.assistant.update({ where, data: { characters: 4994 } });
    const pending = run();
    await started;
    assert.equal((await run()).error, 'SPEECH_BUSY');
    assert.deepEqual(await run([words('Other')]), { error: 'SPEECH_LIMIT', charactersLeft: 0 });
    release();
    assert.equal((await pending).charactersLeft, 0);
    assert.equal((await run()).charactersLeft, 0);
    assert.equal(calls.length, 1);
    assert.equal((await db.assistant.findUniqueOrThrow({ where })).characters, 5000);
  },
);

test('a proposal renews only used MP3s, calculates cue ends across tempos and restricts recordings to the owner', async (t) => {
  const { id, version, run, db, bot, where, a, b, path, cleanup } = await connect(t);
  await run([line, words('Other')]);
  const soon = new Date(Date.now() + 60000);
  await db.draftSpeech.updateMany({ where, data: { expiresAt: soon } });
  const changes = [
    {
      action: 'add_section',
      id: 'end',
      after: 'verse',
      name: 'End',
      beatsPerBar: 4,
      beatUnit: 4,
      bpm: 60,
      bars: 2,
      subdivision: 1,
    },
    { action: 'add_cue', section: 'verse', bar: 4, beat: 4, ...line },
  ];
  const response = await bot.call('propose_changes', { song: id, version, changes });
  assert.equal(response.status, 'waiting');
  assert.deepEqual(response.cues, [
    {
      id: 'change-1',
      section: 'verse',
      bar: 4,
      beat: 4,
      tick: 0,
      ...line,
      seconds: 1.2,
      ends: { section: 'end', bar: 1, beat: 1, tick: 672 },
    },
  ]);
  const [draft] = (await a.send(path + '/drafts')).json();
  const [key] = draft.speech;
  const url = path + '/drafts/' + draft.id + '/speech/0';
  assert.equal((await b.send(url)).statusCode, 404);
  const [clip] = (await a.send(url)).json().clips;
  assert.equal(clip.key, key);
  assert.equal(clip.base64, audio);
  const row = await db.draftSpeech.findFirstOrThrow({ where: { ...where, key } });
  assert.ok(Math.abs(row.expiresAt.getTime() - Date.now() - speechLifetime) < 5000);
  assert.equal(row.milliseconds, 1200);
  assert.equal((await db.project.findUniqueOrThrow({ where: { id } })).head, version);
  await db.draftSpeech.updateMany({
    where: { ...where, key: { not: key } },
    data: { expiresAt: new Date(0) },
  });
  process.env.MCP_ENABLED = 'false';
  await cleanup();
  assert.equal(await db.draftSpeech.count({ where }), 1);
  await a.send(path + '/delete', {});
  assert.equal(await db.draftSpeech.count({ where }), 0);
});

test('legacy recordings are free, voice selection is private and account deletion removes speech', async (t) => {
  const { a, path, run, calls, db, where, version } = await connect(t);
  const hash = (await a.send(path + '/clips', { base64: audio })).json().hash;
  const save = attempt(version, { legacy: hash });
  const cue = save.song.cues[0];
  cue.voice = 'id-ID-Standard-A';
  cue.speakingRate = 1.2;
  assert.equal((await a.send(path + '/revisions', save)).statusCode, 200);
  assert.deepEqual(await run([{ ...words('Verse'), cue: 'legacy' }]), {
    lines: [{ text: 'Verse', seconds: 1.2 }],
    charactersLeft: 5000,
  });
  assert.equal(calls.length, 0);
  await run([{ ...line, cue: 'legacy' }]);
  assert.deepEqual(calls, [
    {
      input: { text: line.text },
      voice: { languageCode: 'id-ID', name: cue.voice },
      audioConfig: { audioEncoding: 'MP3', speakingRate: 1.2 },
    },
  ]);
  assert.equal(await db.draftSpeech.count({ where }), 1);
  await db.user.delete({ where: { id: a.account } });
  assert.equal(await db.draftSpeech.count({ where }), 0);
});

test('two projects compete for the last characters of one connection', async (t) => {
  const { id, db, a, assistant } = await setup(t, true);
  process.env.MCP_SPEECH_ENABLED = 'true';
  const second = (await a.send('/projects', { localId: 'second' })).json().id;
  assert.equal((await a.send('/projects/' + second + '/revisions', attempt())).statusCode, 200);
  const bot = assistant();
  await bot.connect(a, [id, second], true, true);
  const [grant] = (await a.send('/assistants')).json();
  const where = { id: grant.id };
  await db.assistant.update({ where, data: { characters: 4994 } });
  const provider = t.mock.method(globalThis, 'fetch', async () => success());
  const results = await Promise.all(
    [id, second].map((song) => bot.call('generate_speech', { song, lines: [line] })),
  );
  assert.equal(results.filter((r) => r.error === 'SPEECH_LIMIT').length, 1);
  assert.equal(results.filter((r) => r.lines).length, 1);
  assert.equal(provider.mock.callCount(), 1);
  assert.equal((await db.assistant.findUniqueOrThrow({ where })).characters, 5000);
});

test('retrying a silent proposal after speech completes preserves its review deadline', async (t) => {
  const { id, version, bot, run, db, where } = await connect(t);
  const changes = [{ action: 'add_cue', section: 'verse', bar: 1, beat: 1, ...line }];
  const propose = () => bot.call('propose_changes', { song: id, version, changes });
  await propose();
  const before = await db.assistantDraft.findFirstOrThrow({ where });
  assert.deepEqual(before.speechKeys, []);
  await run();
  await propose();
  const after = await db.assistantDraft.findFirstOrThrow({ where });
  assert.equal(after.speechKeys.length, 1);
  assert.deepEqual(after.expiresAt, before.expiresAt);
});
