import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultProject } from '../src/lib/types';
import { sameSong, savedStatus } from '../src/lib/offlineReadiness';

test('offline readiness requires this revision and its rendered clip inventory', async () => {
  const song = createDefaultProject();
  assert.equal(sameSong(undefined, song), false);
  assert.equal(sameSong({ ...song, updatedAt: 'older' }, song), true);
  assert.equal(sameSong({ ...song, id: 'other' }, song), false);
  assert.equal(sameSong({ ...song, song: { ...song.song, title: 'different' } }, song), false);
  assert.equal(sameSong({ ...song, audio: { other: { mimeType: 'audio/mp3' } } }, song), false);
  assert.deepEqual(await savedStatus(song, {}, new AbortController().signal), {
    saved: 'unsupported',
    clips: 'unsupported',
  });
});
