import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { applyDraft } from '../../api/src/contracts/draft';
import { cueCacheKey } from '../src/lib/tts';
import { clipHash } from '../src/lib/songPayload';
import { draftDiff } from '../src/lib/draftDiff';
import { draftStatus, reviewDrafts } from '../src/lib/draftReview';
import { describe, SongSync } from '../src/lib/songSync';
import { cloudApi, type WaitingDraft } from '../src/lib/cloudApi';
import { browserStore, LinkChanged } from '../src/lib/syncStore';
import { createDefaultProject, defaultCue, newId } from '../src/lib/types';
import { editSong, startHistory, stepHistory } from '../src/lib/projectHistory';

async function fixture(t: TestContext) {
  const project = createDefaultProject();
  const section = project.song.sections[0].id;
  project.song.cues.push({ ...defaultCue(section), text: 'Count', audioKey: 'old' });
  const frame = Buffer.alloc(384);
  frame.set([0xff, 0xfb, 0x94, 0]);
  const audio = { old: { base64: frame.toString('base64'), mimeType: 'audio/mpeg' } };
  const open = { project, audio };
  const { local, digest } = await describe(open);
  const base = newId();
  const record = {
    account: 'owner',
    localId: project.id,
    link: newId(),
    project: 'p',
    local,
    digest,
    base,
    sent: digest,
  };
  const draft: WaitingDraft = {
    id: 'a'.repeat(64),
    version: base,
    client: 'https://studio.example.test/app',
    name: 'Helper',
    createdAt: new Date().toISOString(),
    changes: [
      { action: 'update_section', id: section, bpm: 90 },
      { action: 'update_cue', id: project.song.cues[0].id, text: 'Bridge' },
    ],
  };
  const clips: { key: string; hash: string; base64: string }[] = [];
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push(init.method + ' ' + url);
    assert.equal(new Headers(init.headers).get('x-clickcue-account'), 'owner');
    if (url.endsWith('/speech/0')) return Response.json({ clips });
    if (url.endsWith('/drafts')) return Response.json([draft]);
    if (url.endsWith('/answer')) return Response.json({ success: true });
    return Response.json({ schema: 1, head: base });
  });
  const link = new SongSync(browserStore, cloudApi('owner'), record);
  const controller = new AbortController();
  const review = async () =>
    (await reviewDrafts({ open, link, valid: () => true }, controller.signal))[0];
  return { project, section, open, local, record, draft, calls, review, link, controller, clips };
}

test('a preview only reads, changed text loses audio and a single history step restores everything', async (t) => {
  const { review, calls, project, open } = await fixture(t);
  const original = structuredClone(project);
  const row = await review();
  assert.equal(row.status, 'ready');
  assert.deepEqual(project, original);
  assert.deepEqual(calls, ['GET /account/projects/p/drafts', 'GET /account/projects/p']);
  const diff = draftDiff(row.before, row.after, open.audio);
  assert.equal(diff.sections.length, 1);
  assert.equal(diff.cues.length, 1);
  assert.equal(diff.silent, 1);
  assert.equal(diff.characters, 6);
  assert.equal(diff.before, 16);
  assert.ok(diff.after > diff.before);
  const history = editSong(startHistory(project), row.after);
  assert.equal(history.past.length, 1);
  assert.ok(!('audioKey' in history.project.song.cues[0]));
  assert.deepEqual(stepHistory(history, 'undo').project, original);
});

test('a new cue can be edited by its alias, recorded overlaps and speech past the end are visible', async (t) => {
  const { local, section, open } = await fixture(t);
  const after = applyDraft(
    local.song,
    [
      { action: 'add_cue', section, bar: 1, beat: 1, text: 'Again', language: 'en-US' },
      { action: 'update_cue', id: 'change-0', text: 'Stop' },
      { action: 'update_section', id: section, bars: 1, beatsPerBar: 1 },
      { action: 'update_cue', id: local.song.cues[0].id, tick: 959 },
      { action: 'update_cue', id: 'change-0', tick: 959 },
    ],
    newId,
  );
  assert.notEqual(after.cues[1].id, 'change-0');
  const diff = draftDiff(local.song, after, open.audio);
  assert.deepEqual(diff.warnings, [{ cue: 'Count', next: 'Stop' }, { cue: 'Count' }]);
  const removed = applyDraft(after, [{ action: 'remove_cue', id: after.cues[0].id }]);
  assert.equal(draftDiff(after, removed, open.audio).cues[0].after, undefined);
});

test('version, conflicts, in-flight attempts, unsent edits and invalid drafts block acceptance', async (t) => {
  const { record, review, draft, link } = await fixture(t);
  const { base, digest } = record;
  assert.equal(draftStatus(record, 'other', base, digest), 'stale');
  assert.equal(draftStatus(record, 'other', 'other', digest), 'update');
  assert.equal(draftStatus({ ...record, conflict: 'other' }, base, base, digest), 'conflict');
  assert.equal(draftStatus({ ...record, unknownBase: true }, base, base, digest), 'conflict');
  assert.equal(
    draftStatus(
      { ...record, attempt: { ...record.local, digest, id: newId(), schema: 1, parent: base } },
      base,
      base,
      digest,
    ),
    'pending',
  );
  assert.equal(draftStatus(record, base, base, 'unsent'), 'pending');
  assert.equal(draftStatus({ ...record, digest: 'unsent' }, base, base, digest), 'pending');
  draft.changes = [{ action: 'remove_section', id: 'unknown' }];
  assert.equal((await review()).status, 'invalid');
  link.mismatch = true;
  assert.equal((await review()).status, 'conflict');
  draft.createdAt = new Date(0).toISOString();
  assert.equal((await review()).status, 'expired');
  draft.id = '../wrong';
  await assert.rejects(review);
});

test('answer is bound to the reviewed digest, and closing cancels acceptance', async (t) => {
  const { review, calls, draft, controller } = await fixture(t);
  const row = await review();
  assert.equal(row.status, 'ready');
  const id = draft.id;
  draft.id = 'b'.repeat(64);
  await row.reject();
  assert.equal(calls.at(-1), 'POST /account/projects/p/drafts/' + id + '/answer');
  controller.abort();
  await assert.rejects(
    row.accept(() => assert.fail()),
    LinkChanged,
  );
});

test('speech previews match the changed voice, verify MP3 bytes and keep the open cache untouched', async (t) => {
  const { open, draft, review, clips } = await fixture(t);
  const key = await cueCacheKey({ ...open.project.song.cues[0], text: 'Bridge' });
  const { base64 } = open.audio.old;
  const original = structuredClone(open);
  const hash = await clipHash(base64);
  assert.ok(hash);
  draft.speech = [hash];
  assert.equal((await review()).status, 'invalid');
  draft.speech = [key];
  assert.equal((await review()).status, 'invalid');
  clips.push({ key, hash: '0'.repeat(64), base64 });
  assert.equal((await review()).status, 'invalid');
  clips[0].hash = hash;
  const row = await review();
  assert.equal(row.status, 'ready');
  assert.ok('audioKey' in row.after.cues[0]);
  assert.equal(row.after.cues[0].audioKey, key);
  assert.deepEqual(row.audio[key], open.audio.old);
  assert.deepEqual(open, original);
});
