import assert from 'node:assert/strict';
import test from 'node:test';
import { inventory, checkDecoding } from '../src/lib/audioReadiness';
import { AudioClock, reference, setup } from './audioClock';

test('inventory distinguishes missing inputs, blanks and linked files before decoding', (t) => {
  const { options } = setup(t);
  reference(options, 0);
  reference(options, 0, 'missing');
  delete options.referenceFiles.missing;
  const cue = options.song.cues[0]!;
  options.song.cues.push(
    { ...cue, id: 'blank', text: ' ', audioKey: undefined },
    { ...cue, id: 'lost', text: 'Next', audioKey: 'gone' },
  );
  const result = inventory(options.song, options.cueAudio, options.referenceFiles);
  assert.deepEqual(
    result.missingCues.map((c) => c.id),
    ['lost'],
  );
  assert.deepEqual(
    result.disconnected.map((r) => r.sha256),
    ['missing'],
  );
  assert.equal(result.cues.length, 2);
});

test('silent checks warm playback once per distinct input and never reuse replacements', async (t) => {
  const { options, clock, engine } = setup(t);
  reference(options, 0);
  options.song.cues.push({ ...options.song.cues[0]!, id: 'repeat' });
  const inspect = () =>
    checkDecoding(
      clock.asContext(),
      new AbortController().signal,
      engine.cache,
      options.song,
      options.cueAudio,
      options.referenceFiles,
    );
  assert.deepEqual(await inspect(), { checked: 2, brokenCues: [], brokenFiles: [] });
  await inspect();
  assert.equal(clock.decodeCount, 2);
  assert.equal(clock.starts.length, 0);
  const replay = new AudioClock();
  await engine.start(options, replay.asContext());
  assert.equal(replay.decodeCount, 0);
  engine.stop();
  options.referenceFiles.track = new Blob([]);
  options.cueAudio.tone = { base64: '!', mimeType: 'audio/wav' };
  const errors = await inspect();
  assert.equal(errors.brokenCues.length, 2);
  assert.deepEqual(errors.brokenFiles, ['track']);
});

test('a cancelled check cannot seed playback from an obsolete decode', async (t) => {
  const { options, clock, engine } = setup(t);
  const controller = new AbortController();
  const decode = clock.decodeAudioData.bind(clock);
  clock.decodeAudioData = async (bytes) => {
    controller.abort();
    return decode(bytes);
  };
  await checkDecoding(
    clock.asContext(),
    controller.signal,
    engine.cache,
    options.song,
    options.cueAudio,
    options.referenceFiles,
  );
  assert.equal(engine.cache.cue(options.cueAudio.tone!), undefined);
});
