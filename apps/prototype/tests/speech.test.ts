import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseMcue } from '../../web/src/lib/mcue';
import { cueCacheKey, type TtsRequest } from '../../web/src/lib/tts';
import { createDefaultProject, defaultCue, type Song } from '../../web/src/lib/types';
import { assistantApi } from '../src/assistantApi';
import { MAX_SPEECH_CHARACTERS } from '../src/draft';
import { replaceSong, reviewDrafts } from '../src/draftReview';
import { mp3Milliseconds } from '../src/mp3';
import { describeSong } from '../src/songView';
import { fakeSpeak, speech, startAssistants } from './assistant';
import { mp3 } from './browser';
import { twoDevices } from './device';

/** An assistant that may generate speech, and every request to the voice service. */
async function start(t: Parameters<typeof startAssistants>[0]) {
  const spoken: TtsRequest[] = [];
  const broken = new Set<string>();
  const service = await startAssistants(t, async (request) => {
    spoken.push(request);
    if (broken.has(request.text)) throw new Error('Secret provider detail');
    return fakeSpeak(request);
  });
  const song = await service.ani.createProject('song');
  const app = service.assistant();
  await app.connect(service.ani, { songs: [song] });
  const say = (...texts: string[]) =>
    app.call('generate_speech', {
      song,
      lines: texts.map((text) => ({ text, language: 'en-US' })),
    });
  return { ...service, app, song, spoken, broken, say, texts: () => spoken.map((r) => r.text) };
}

test('the length of a recording comes from its frames', () => {
  const demo = readFileSync(new URL('../../web/public/demo/sound-check.mcue', import.meta.url));
  const { audio } = parseMcue(demo);
  // The lengths that macOS reports for these two files.
  assert.deepEqual(
    new Set(Object.values(audio).map(({ base64 }) => mp3Milliseconds(base64))),
    new Set([936, 1032]),
  );
  const frame = Buffer.from(speech('x'), 'base64').subarray(0, 96);
  const tag = Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 1, 2]), frame, frame]);
  // The tag is 130 bytes long and hides one frame and a part of the next.
  const tagged = Buffer.concat([tag.subarray(0, 140), frame, Buffer.from('end'), frame]);
  assert.equal(mp3Milliseconds(tagged.toString('base64')), 48);
  // MPEG 1 at 128 kbit/s and 44.1 kHz, once with a padding byte.
  const long = (padding: number) => {
    const bytes = Buffer.alloc(417 + padding);
    bytes.set([0xff, 0xfb, 0x90 + padding * 2, 0]);
    return bytes;
  };
  const stereo = Buffer.concat([long(1), long(0), long(1)]).toString('base64');
  assert.equal(mp3Milliseconds(stereo), 78);
  assert.equal(mp3Milliseconds(Buffer.from('not a recording').toString('base64')), 0);
  assert.equal(mp3Milliseconds(''), 0);
});

test('a cue ends at a position in the tempo of the section where it ends', () => {
  const { song: empty } = createDefaultProject();
  const [verse] = empty.sections;
  const cue = (id: string, sectionId: string, bar: number, beat: number, audioKey?: string) => ({
    ...defaultCue(sectionId),
    ...{ id, bar, beat, audioKey },
  });
  const song: Song = {
    ...empty,
    sections: [
      { ...verse, id: 'verse', bpm: 120, bars: 2 },
      { ...verse, id: 'chorus', bpm: 60, bars: 1 },
    ],
    cues: [
      cue('across', 'verse', 2, 4, 'second'),
      cue('exact', 'verse', 1, 1, 'second'),
      cue('next', 'verse', 1, 3, 'second'),
      cue('silent', 'verse', 1, 4),
      cue('last', 'chorus', 1, 4, 'long'),
    ],
  };
  const lengths = new Map([
    ['second', 1000],
    ['long', 1001],
  ]);
  const times = describeSong(song, lengths).cues.map((item) => {
    const { seconds, ends, overlaps } = { seconds: undefined, ends: undefined, ...item };
    return [item.id, seconds, ends && Object.values(ends), overlaps];
  });
  assert.deepEqual(times, [
    // Half a second at 120 BPM, then half a beat at 60 BPM.
    ['across', 1, ['chorus', 1, 1, 480], undefined],
    // Ending where the next cue starts is no overlap.
    ['exact', 1, ['verse', 1, 3, 0], undefined],
    ['next', 1, ['verse', 2, 1, 0], 'silent'],
    ['silent', undefined, undefined, undefined],
    ['last', 1.001, null, undefined],
  ]);
});

test('generated speech tells the length, costs once and changes no song', async (t) => {
  const { app, song, rows, say, texts, spoken } = await start(t);
  const before = [rows('project'), rows('revision'), rows('clip'), rows('draft')];
  assert.deepEqual(await say('Chorus', ' Two   bars ', 'Chorus'), {
    lines: [
      { text: 'Chorus', seconds: 0.72 },
      { text: 'Two   bars', seconds: 0.96 },
      { text: 'Chorus', seconds: 0.72 },
    ],
    charactersLeft: MAX_SPEECH_CHARACTERS - 14,
  });
  assert.deepEqual(texts(), ['Chorus', 'Two bars']);
  const request = { text: 'Chorus', languageCode: 'en-US', voice: '', speakingRate: 1 };
  assert.deepEqual(spoken[0], request);
  assert.equal((await say('Chorus')).charactersLeft, MAX_SPEECH_CHARACTERS - 14);
  assert.equal(texts().length, 2);
  assert.deepEqual([rows('project'), rows('revision'), rows('clip'), rows('draft')], before);

  // The proposal says where the cues end, and which one speaks into another.
  const { sections } = await app.call('read_song', { song });
  const [{ id: section }] = sections as { id: string }[];
  const cue = { action: 'add_cue', section, bar: 1, language: 'en-US' };
  const { cues } = await app.propose(song, [
    { ...cue, beat: 1, text: 'Chorus' },
    { ...cue, beat: 2, text: 'Two bars' },
    { ...cue, beat: 4, text: 'Silent' },
  ]);
  assert.deepEqual(
    (cues as { id: string; ends?: object; overlaps?: string }[]).map(({ id, ends, overlaps }) => [
      ...[id, ends, overlaps],
    ]),
    [
      ['change-0', { section, bar: 1, beat: 2, tick: 422 }, 'change-1'],
      ['change-1', { section, bar: 1, beat: 3, tick: 883 }, undefined],
      ['change-2', undefined, undefined],
    ],
  );
  assert.equal(texts().length, 2);
});

test('an accepted draft brings its speech along without paying again', async (t) => {
  const { browser, assistant, spoken, rows } = await start(t);
  const { laptop, tablet } = await twoDevices(browser);
  const project = laptop.sync!.record.project;
  const app = assistant();
  await app.connect(laptop.browser, { songs: [project] });
  const [old] = laptop.song.project.song.cues;
  await laptop.edit({ cues: [{ ...old, voice: 'id-ID-Wavenet-A', speakingRate: 1.2 }] });
  assert.equal(await laptop.sync!.run(), 'synced');

  // The recording that the song already has is measured as well.
  const view = await app.call('read_song', { song: project });
  assert.equal((view.cues as { seconds: number }[])[0].seconds, 0.024);
  const lines = [
    { text: 'Bridge', language: 'id-ID', cue: old.id },
    { text: 'Bridge', language: 'en-US', cue: old.id },
    { text: 'Go', language: 'id-ID' },
  ];
  await app.call('generate_speech', { song: project, lines });
  // The cue keeps its hidden voice, but not in another language.
  assert.deepEqual(
    spoken.map(({ voice, speakingRate }) => [voice, speakingRate]),
    [
      ['id-ID-Wavenet-A', 1.2],
      ['', 1.2],
      ['', 1],
    ],
  );
  assert.equal(
    (await app.call('generate_speech', { song: project, lines: [{ ...lines[0], cue: 'gone' }] }))
      .error,
    'UNKNOWN_CUE',
  );
  await app.propose(project, [
    { action: 'update_cue', id: old.id, text: 'Bridge' },
    { action: 'add_cue', section: old.sectionId, bar: 2, beat: 1, text: 'Go', language: 'id-ID' },
    { action: 'add_cue', section: old.sectionId, bar: 3, beat: 1, text: 'No', language: 'id-ID' },
  ]);

  const studio = {
    options: laptop.options,
    saved: () => Promise.resolve(laptop.song),
    save: (next: typeof laptop.song) => {
      for (const [key, item] of Object.entries(next.audio)) laptop.audio.set(key, item);
      laptop.song = next;
      return Promise.resolve();
    },
  };
  const api = assistantApi(laptop.browser.account, laptop.browser.fetch);
  const { before, reviews } = (await reviewDrafts(studio, api))!;
  const after = reviews[0].after!;
  const [bridge, go, silent] = after.project.song.cues;
  // Studio finds the same key for these words, so it does not generate them again.
  assert.equal(bridge.audioKey, await cueCacheKey(bridge));
  assert.deepEqual(
    [bridge, go].map(({ audioKey }) => after.audio[audioKey!].base64),
    [speech('Bridge'), speech('Go')],
  );
  assert.ok(Object.hasOwn(after.project.audio, bridge.audioKey!));
  assert.equal(silent.audioKey, undefined);

  assert.equal(await replaceSong(studio, before, after), 'synced');
  assert.equal(await tablet.sync!.run(), 'update');
  await tablet.load(await tablet.sync!.update());
  assert.equal(tablet.song.audio[bridge.audioKey!].base64, speech('Bridge'));
  assert.equal(spoken.length, 3);
  assert.equal(await replaceSong(studio, after, before), 'synced');
  assert.equal(laptop.song.project.song.cues[0].text, 'Reff');

  // Speech is deleted with the cloud copy of the song.
  assert.equal(rows('speech').length, 3);
  await laptop.browser.send('POST', `/projects/${project}/delete`);
  assert.deepEqual(rows('speech'), []);
});

test('only a musician who allowed speech pays for it, up to the limit', async (t) => {
  const { ani, app, assistant, song, database, rows, say, texts } = await start(t);
  const allowed = async (choice: object) => {
    const other = assistant('other.example.net');
    await other.connect(ani, { songs: [song], ...choice });
    const lines = [{ text: 'Go', language: 'en-US' }];
    return (await other.call('generate_speech', { song, lines })).error;
  };
  assert.equal(await allowed({ speech: false }), 'SPEECH_NOT_ALLOWED');
  // Speech without drafts is never stored as a permission.
  assert.equal(await allowed({ drafts: false }), 'SPEECH_NOT_ALLOWED');
  assert.deepEqual(new Set(rows('assistant').map((row) => row.speech)), new Set([1, 0]));
  assert.deepEqual(texts(), []);

  database.exec(`update assistant set characters = ${MAX_SPEECH_CHARACTERS - 10}`);
  assert.deepEqual(await say('Eleven char'), { error: 'SPEECH_LIMIT', charactersLeft: 10 });
  assert.deepEqual(texts(), []);
  // Calls at the same moment share what is left.
  const answers = await Promise.all(['Four', 'Five', 'Nine', 'Zero'].map((text) => say(text)));
  assert.equal(answers.filter(({ error }) => error === 'SPEECH_LIMIT').length, 2);
  assert.equal(texts().length, 2);
  // Known words stay free, and connecting again starts a new count.
  assert.equal((await say(texts()[0])).error, undefined);
  await app.connect(ani, { songs: [song] });
  assert.equal((await say('Eleven char')).charactersLeft, MAX_SPEECH_CHARACTERS - 11);

  const wrong = [[], Array(21).fill('x'), ['x'.repeat(301)], [' ']];
  for (const lines of wrong) assert.equal((await say(...lines)).error, 'REFUSED');
});

test('a failing voice service keeps what worked and names nothing private', async (t) => {
  const { say, broken, texts, log, rows, app, song } = await start(t);
  broken.add('Bridge');
  const failed = await say('Chorus', 'Bridge');
  const charactersLeft = MAX_SPEECH_CHARACTERS - 12;
  assert.deepEqual(failed, { error: 'SPEECH_UNAVAILABLE', charactersLeft });
  assert.equal(rows('speech').length, 1);
  broken.clear();
  assert.equal((await say('Chorus', 'Bridge')).charactersLeft, MAX_SPEECH_CHARACTERS - 18);
  assert.deepEqual(texts(), ['Chorus', 'Bridge', 'Bridge']);
  assert.deepEqual(
    log.map(({ tool, result }) => [tool, result]),
    [
      ['generate_speech', 'SPEECH_UNAVAILABLE'],
      ['generate_speech', 'OK'],
    ],
  );
  assert.ok(!/Chorus|Bridge|Secret/.test(JSON.stringify(log)));
  const seen = JSON.stringify(await app.call('read_song', { song }));
  assert.ok(!seen.includes(speech('Chorus').slice(0, 40)));
});

test('speech expires, unless a waiting draft uses it, and belongs to one account', async (t) => {
  const { ani, app, browser, database, song, say, rows, texts } = await start(t);
  await say('Chorus', 'Bridge');
  const soon = new Date(Date.now() + 60_000).toISOString();
  database.exec(`update speech set expiresAt = '${soon}'`);
  const { sections } = await app.call('read_song', { song });
  const [{ id: section }] = sections as { id: string }[];
  const cue = { action: 'add_cue', section, bar: 1, beat: 1, language: 'en-US' };
  await app.propose(song, [{ ...cue, text: 'Chorus' }]);
  assert.equal(rows('speech').filter(({ expiresAt }) => expiresAt === soon).length, 1);

  const keys = async (from = ani) => from.send('GET', `/projects/${song}/speech`);
  const [key] = (await (await keys()).json()) as string[];
  const budi = browser();
  await budi.signIn('budi');
  for (const path of ['', `/${key}`])
    assert.equal((await budi.send('GET', `/projects/${song}/speech${path}`)).status, 404);
  assert.equal((await ani.send('GET', `/projects/${song}/speech/${mp3(1)}`)).status, 404);

  database.exec(`update speech set expiresAt = '2020-01-01T00:00:00.000Z'`);
  assert.deepEqual(await (await keys()).json(), []);
  await say('Outro');
  assert.equal(rows('speech').length, 1);
  assert.deepEqual(texts(), ['Chorus', 'Bridge', 'Outro']);
});
