import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultProject, defaultCue, type Song } from '../../web/src/lib/types';
import { clipHash, MAX_CLIP_BYTES, songDigest, toCloudSong } from '../src/songPayload';

const hash = 'a'.repeat(64);

function planted(): Song {
  const { song } = createDefaultProject();
  const secret = { handle: 'PRIVATE', path: 'PRIVATE', waveform: ['PRIVATE'], muted: 'PRIVATE' };
  const cue = { ...defaultCue(song.sections[0].id), text: 'Reff', audioKey: 'voice', ...secret };
  const track = { name: '/Users/PRIVATE/drums.wav', size: 9, sha256: 'f1', gain: 1, offset: 2 };
  return {
    ...song,
    ...secret,
    sections: [{ ...song.sections[0], ...secret }],
    cues: [cue],
    references: [
      { ...track, ...secret },
      { ...track, sha256: 'f2', name: 'C:\\PRIVATE\\bass.wav' },
    ],
  };
}

test('only the listed song fields leave the device', () => {
  const { song, clips } = toCloudSong(planted(), { voice: hash, unused: hash, other: 'PRIVATE' });
  assert.doesNotMatch(JSON.stringify([song, clips]), /PRIVATE/);
  assert.deepEqual(clips, { voice: hash });
  assert.equal(song.cues[0].audioKey, 'voice');
  assert.deepEqual(song.references[0], {
    ...{ name: 'drums.wav', size: 9, sha256: 'f1', gain: 1, offset: 2 },
  });
  assert.equal(song.references[1].name, 'bass.wav');
});

test('a cue without its recording is sent as text', () => {
  for (const clips of [{}, { voice: undefined }, { voice: 'not a fingerprint' }]) {
    const cloud = toCloudSong(planted(), clips);
    assert.deepEqual(cloud.clips, {});
    assert.equal(cloud.song.cues[0].text, 'Reff');
    assert.ok(!('audioKey' in cloud.song.cues[0]));
  }
});

test('the digest changes with the song and its audio, not with a repeated pass', async () => {
  const song = planted();
  const cloud = toCloudSong(song, { voice: hash });
  const digest = await songDigest(cloud);
  assert.equal(await songDigest(toCloudSong(cloud.song, cloud.clips)), digest);
  assert.notEqual(await songDigest(toCloudSong(song, { voice: 'b'.repeat(64) })), digest);
  assert.notEqual(await songDigest(toCloudSong({ ...song, cueGain: 0.5 }, cloud.clips)), digest);
});

test('only short MP3 files count as cue audio', async () => {
  const base64 = (bytes: number[], length = bytes.length) =>
    Buffer.concat([Buffer.from(bytes), Buffer.alloc(length - bytes.length)]).toString('base64');
  const mp3 = [0xff, 0xf3, 0x44, 0xc4];
  assert.match((await clipHash(base64(mp3)))!, /^[a-f0-9]{64}$/);
  assert.ok(await clipHash(base64([0x49, 0x44, 0x33, 4])));
  assert.ok(await clipHash(base64(mp3, MAX_CLIP_BYTES)));
  assert.equal(await clipHash(base64(mp3, MAX_CLIP_BYTES + 1)), undefined);
  assert.equal(await clipHash(Buffer.from('RIFF....WAVEfmt ').toString('base64')), undefined);
  for (const broken of ['', '***']) assert.equal(await clipHash(broken), undefined);
});
