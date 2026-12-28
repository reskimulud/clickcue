import assert from 'node:assert/strict';
import test from 'node:test';
import { HttpException } from '@nestjs/common';
import type { AccountDatabase } from '../src/accounts/account-database.js';
import { ClipPipe, RevisionPipe } from '../src/accounts/revision.dto.js';
import { RevisionService } from '../src/accounts/revision.service.js';
import { StorageService } from '../src/accounts/storage.service.js';
import { attempt, cue, mp3 } from './song-fixture.js';

const MB = 1024 * 1024;
const invalid = (code: string) => (error: unknown) =>
  error instanceof HttpException && (error.getResponse() as { code?: string }).code === code;

test('a cue contains at most one MiB of complete MPEG Layer III frames', () => {
  const parse = (base64: unknown) => new ClipPipe().transform({ base64 });
  const full = parse(mp3(MB));
  assert.equal(full.audio.byteLength, MB);
  assert.ok(full.milliseconds > 0);
  const frame = Buffer.from(mp3(), 'base64');
  const tagged = Buffer.concat([Buffer.from([73, 68, 51, 4, 0, 0, 0, 0, 0, 0]), frame]);
  assert.equal(parse(tagged.toString('base64')).milliseconds, 24);
  for (const data of [
    null,
    '',
    '!!!!',
    'SUQz',
    'UklGRg==',
    mp3(MB + 1),
    frame.subarray(0, 20).toString('base64'),
    Buffer.concat([frame, Buffer.from('hidden')]).toString('base64'),
  ]) {
    assert.throws(() => parse(data), invalid('INVALID_CLIP'));
  }
});

test('unsupported schemas, invalid arrangements and unreferenced clip keys cannot be stored', () => {
  const pipe = new RevisionPipe();
  const body = attempt('', { voice: 'f'.repeat(64) });
  for (const schema of [0, 2, -1, '1', 1.5]) {
    assert.throws(() => pipe.transform({ ...body, schema }), invalid('OUTDATED'));
  }
  for (const patch of [
    { id: 'bad' },
    { parent: false },
    { resolved: 'yes' },
    { song: null },
    { clips: {} },
    { clips: [] },
    { clips: { voice: 'bad' } },
    { clips: { ...body.clips, private: 'a'.repeat(64) } },
    { song: { ...body.song, sections: [] } },
    { song: { ...body.song, clickGain: {} } },
    { song: { ...body.song, references: [{ name: 'x', sha256: 'bad' }] } },
    { song: { ...body.song, cues: [{ ...cue('voice'), sectionId: 'absent' }] } },
    { song: { ...body.song, cues: [{ ...cue('voice'), tick: 960 }] } },
  ])
    assert.throws(() => pipe.transform({ ...body, ...patch }), invalid('INVALID_SONG'));
});

test('arrangement limit counts UTF-8 bytes of the allowlisted content', () => {
  const body = attempt('', { voice: 'a'.repeat(64) });
  const c = { ...cue('voice'), text: '歌'.repeat(300) };
  body.song.cues = Array.from({ length: 1000 }, (_, i) => ({ ...c, id: String(i) }));
  assert.ok(JSON.stringify(body).length < MB);
  assert.throws(() => new RevisionPipe().transform(body), invalid('SONG_TOO_LARGE'));
  body.song.cues.length = 800;
  assert.equal(new RevisionPipe().transform(body).content.song.cues.length, 800);
});

test('the 20 MiB budget counts each distinct MP3 once before moving the head', async (t) => {
  const hashes = Array.from({ length: 21 }, (_, i) => i.toString(16).padStart(64, '0'));
  const update = t.mock.fn();
  const create = t.mock.fn();
  const tx = {
    $queryRaw: () => [{ head: '', schema: 0, bytes: 0n }],
    $executeRaw: t.mock.fn(),
    revision: { findUnique: () => null, create },
    project: { update },
    clip: {
      findMany: ({ where }: { where: { hash: { in: string[] } } }) =>
        where.hash.in.map((hash) => ({ hash, size: MB })),
    },
  };
  const client = { $transaction: (run: (db: typeof tx) => unknown) => run(tx) };
  const store = { required: { client } } as unknown as AccountDatabase;
  const service = new RevisionService(store, new StorageService(store));
  const clips = Object.fromEntries(hashes.map((hash, i) => ['key' + i, hash]));
  const save = () =>
    service.save('owner', 'song', new RevisionPipe().transform(attempt('', clips)));
  await assert.rejects(save(), invalid('SONG_TOO_LARGE'));
  assert.equal(update.mock.callCount(), 0);
  assert.equal(create.mock.callCount(), 0);
  clips.key20 = clips.key0;
  await save();
  assert.equal(update.mock.callCount(), 1);
  assert.equal(create.mock.callCount(), 1);
});

test('an upload is charged once and a duplicate refreshes its grace period at the limit', async () => {
  const clip = new ClipPipe().transform({ base64: mp3() });
  let stored = false;
  let bytes = 32n * 1024n * 1024n;
  const tx = {
    $queryRaw: () => [{ head: '', schema: 0, bytes }],
    clip: {
      updateMany: () => ({ count: stored ? 1 : 0 }),
      create: () => ({ hash: clip.hash }),
    },
  };
  const client = { $transaction: (run: (db: typeof tx) => unknown) => run(tx) };
  const store = { required: { client } } as unknown as AccountDatabase;
  const service = new RevisionService(store, new StorageService(store));
  const upload = () => service.upload('owner', 'song', clip);
  assert.deepEqual(await upload(), { hash: clip.hash });
  bytes += 1n;
  await assert.rejects(upload(), invalid('STORAGE_QUOTA_EXCEEDED'));
  stored = true;
  assert.deepEqual(await upload(), { hash: clip.hash });
});
