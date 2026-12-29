import assert from 'node:assert/strict';
import test from 'node:test';
import { copyShared } from '../src/lib/sharing';
import { cloudApi, sharedApi, SyncError, type Attempt } from '../src/lib/cloudApi';
import { clipHash, describeSong, songDigest, SONG_SCHEMA } from '../src/lib/songPayload';
import { createDefaultProject, defaultCue, newId, type Song } from '../src/lib/types';

const frame = Buffer.alloc(384);
frame.set([0xff, 0xfb, 0x94, 0]);
const base64 = frame.toString('base64');
const owner = 'owner';

async function fixture() {
  const project = createDefaultProject();
  const song = project.song;
  const section = song.sections[0];
  const cue = { ...defaultCue(section.id), text: 'Verse', audioKey: 'speech', tick: 150 };
  const silent = { ...defaultCue(section.id), audioKey: 'missing' };
  const reference = {
    name: 'reference.wav',
    sha256: 'a'.repeat(64),
    size: 400,
    offset: 2,
    gain: 0.5,
  };
  const expected: Song = structuredClone({ ...song, cues: [cue, silent], references: [reference] });
  delete expected.cues[1].audioKey;
  Object.assign(section, { muted: true, waveform: ['PRIVATE'] });
  Object.assign(cue, { undo: 'PRIVATE' });
  song.cues = [cue, silent];
  song.references = [
    Object.assign(reference, {
      name: 'C:\\PRIVATE/folder/reference.wav',
      bytes: 'PRIVATE',
      handle: 'PRIVATE',
      solo: true,
    }),
  ];
  Object.assign(song, { preferences: 'PRIVATE', selection: 'PRIVATE', undo: 'PRIVATE' });
  const local = await describeSong(song, {
    speech: { mimeType: 'audio/mpeg', base64 },
    unused: { mimeType: 'audio/wav', base64: 'PRIVATE' },
  });
  const attempt: Attempt = { id: newId(), parent: '', schema: SONG_SCHEMA, ...local };
  return { expected, attempt, reference, song };
}

test('only allowed metadata and cue MP3s cross the account boundary in captured requests', async () => {
  const { expected, attempt } = await fixture();
  const hash = await clipHash(base64);
  assert.ok(hash);
  assert.deepEqual(attempt.song, expected);
  assert.deepEqual(attempt.clips, { speech: hash });
  // An unsent attempt can contain additional device state when read back from storage.
  Object.assign(attempt, { digest: 'PRIVATE', undo: 'PRIVATE', preferences: 'PRIVATE' });
  Object.assign(attempt.song.references[0], { file: 'PRIVATE', waveform: 'PRIVATE' });
  Object.assign(attempt.clips, { other: 'PRIVATE' });
  const capture: { path: string; body: unknown }[] = [];
  const api = cloudApi(owner, async (path, init) => {
    assert.equal(new Headers(init?.headers).get('X-ClickCue-Account'), owner);
    assert.equal(init?.credentials, 'same-origin');
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.redirect, 'error');
    capture.push({ path: String(path), body: JSON.parse(String(init?.body)) });
    return Response.json({ head: attempt.id, hash });
  });
  await api.save('song', attempt);
  await api.saveClip('song', base64);
  assert.deepEqual(capture, [
    {
      path: '/account/projects/song/revisions',
      body: {
        id: attempt.id,
        parent: '',
        schema: 1,
        song: expected,
        clips: { speech: hash },
        resolved: false,
      },
    },
    { path: '/account/projects/song/clips', body: { base64 } },
  ]);
  assert.doesNotMatch(JSON.stringify(capture), /PRIVATE/);
});

test('owner operations, history, downloads and hashes survive JSON key reordering', async () => {
  const { attempt } = await fixture();
  const { id, schema, song, clips } = attempt;
  const project = {
    id: 'p',
    localId: 'local',
    title: song.title,
    head: id,
    schema,
    updatedAt: 'today',
  };
  const content = { song: Object.fromEntries(Object.entries(song).reverse()), clips };
  const replies = [
    [project, { ...project, head: '' }],
    project,
    { ...project, revisions: [{ id }] },
    { content, schema, createdAt: 'today' },
    { base64 },
    { success: true },
  ];
  const paths: string[] = [];
  const api = cloudApi(owner, async (url, init) => {
    paths.push(init!.method + ' ' + url);
    return Response.json(replies.shift());
  });
  assert.deepEqual(await api.list(), [project]);
  assert.deepEqual(await api.create('local'), project);
  assert.equal((await api.project('p')).revisions[0].id, id);
  const restored = await api.revision('p', id);
  const playable: Song = restored.content.song;
  assert.deepEqual(playable, song);
  assert.equal(await songDigest(restored.content), await songDigest(attempt));
  assert.deepEqual(await api.clip('p', clips.speech), { base64 });
  assert.deepEqual(await api.remove('p'), { success: true });
  assert.deepEqual(paths, [
    'GET /account/projects',
    'POST /account/projects',
    'GET /account/projects/p',
    'GET /account/projects/p/revisions/' + id,
    'GET /account/projects/p/clips/' + clips.speech,
    'POST /account/projects/p/delete',
  ]);
});

test('conflicts and missing clips retain recovery details and outages stay retryable', async () => {
  const { attempt } = await fixture();
  for (const [status, code, reason] of [
    [401, 'UNAUTHORIZED', 'signed-out'],
    [409, 'ACCOUNT_CHANGED', 'signed-out'],
    [409, 'OUTDATED', 'outdated'],
    [404, 'PROJECT_NOT_FOUND', 'removed'],
    [503, 'ACCOUNT_UNAVAILABLE', 'waiting'],
    [429, 'RATE_LIMIT', 'waiting'],
    [409, 'VERSION_CONFLICT', 'rejected'],
    [422, 'MISSING_CLIPS', 'rejected'],
  ] as const) {
    const details = { head: attempt.id, missing: [attempt.clips.speech] };
    const api = cloudApi(owner, async () => Response.json({ code, ...details }, { status }));
    await assert.rejects(api.save('p', attempt), (error) => {
      assert.ok(error instanceof SyncError);
      assert.equal(error.reason, reason);
      if (reason === 'rejected') assert.deepEqual(error.details, details);
      return true;
    });
  }
  const portal = cloudApi(owner, async () => new Response('<html>Sign in</html>'));
  await assert.rejects(portal.list(), { reason: 'waiting' });
});

test('invalid audio, schema mismatches and bad acknowledgements never count as saved', async () => {
  const { attempt, song } = await fixture();
  const api = cloudApi(owner, async () => Response.json({ schema: 2, base64: 'UklGRg==' }));
  await assert.rejects(api.save('p', { ...attempt, schema: 2 }), { reason: 'outdated' });
  await assert.rejects(api.revision('p', attempt.id), { reason: 'outdated' });
  await assert.rejects(api.save('p', attempt), { reason: 'waiting' });
  await assert.rejects(api.clip('p', attempt.clips.speech), { reason: 'waiting' });
  await assert.rejects(api.saveClip('p', base64), { reason: 'waiting' });
  await assert.rejects(api.saveClip('p', 'UklGRg=='), { code: 'INVALID_CLIP' });
  await assert.rejects(
    describeSong(song, { speech: { mimeType: 'audio/wav', base64: 'UklGRg==' } }),
  );
  await assert.rejects(api.remove('../sign-out'), { reason: 'rejected' });
  await assert.rejects(api.remove('p'), { reason: 'waiting' });
});

test('anonymous reads use a header only and exclude session, referrer and cached responses', async () => {
  const { attempt, expected } = await fixture();
  const code = 'a'.repeat(32);
  const { signal } = new AbortController();
  const paths: string[] = [];
  const api = sharedApi(code, signal, async (url, init) => {
    paths.push(String(url));
    assert.deepEqual(Object.fromEntries(new Headers(init?.headers)), { 'x-clickcue-share': code });
    assert.equal(init?.credentials, 'omit');
    assert.equal(init?.referrerPolicy, 'no-referrer');
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.redirect, 'error');
    assert.equal(init?.method, 'GET');
    return Response.json(
      String(url).includes('/clips/') ? { base64 } : { schema: 1, content: attempt },
    );
  });
  assert.deepEqual((await api.song()).content.song, expected);
  await api.clip(attempt.clips.speech);
  assert.deepEqual(paths, ['/account/shared', '/account/shared/clips/' + attempt.clips.speech]);
});

test('malformed links never leave the browser and newer schemas are rejected', async () => {
  const { signal } = new AbortController();
  const invalid = sharedApi('invalid', signal, async () => assert.fail('unexpected request'));
  await assert.rejects(invalid.song(), { reason: 'removed' });
  const newer = sharedApi('b'.repeat(32), signal, async () => Response.json({ schema: 999 }));
  await assert.rejects(newer.song(), { reason: 'outdated' });
});

test('recheck even a clip-free copy and reject revoked or changed contents', async () => {
  const { signal } = new AbortController();
  const content = { song: createDefaultProject().song, clips: {} };
  const latest = structuredClone(content);
  let active = true;
  const api = sharedApi('c'.repeat(32), signal, async () =>
    active
      ? Response.json({ schema: 1, content: latest })
      : Response.json({ code: 'SHARE_NOT_FOUND' }, { status: 404 }),
  );
  const copy = () => copyShared(api, content, signal, true);
  assert.notEqual((await copy()).project.id, (await copy()).project.id);
  latest.song.title = 'Unexpected edit';
  await assert.rejects(copy(), { reason: 'removed' });
  active = false;
  await assert.rejects(copy(), { reason: 'removed' });
});
