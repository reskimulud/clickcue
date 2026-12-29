import assert from 'node:assert/strict';
import test from 'node:test';
import { cloudApi, SyncError, type Attempt } from '../src/lib/cloudApi';
import { describe, SongSync } from '../src/lib/songSync';
import { scheduleSync } from '../src/lib/syncSchedule';
import { browserStore, type SyncRecord } from '../src/lib/syncStore';
import { createDefaultProject, defaultCue, newId } from '../src/lib/types';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}

async function fixture() {
  const open = { project: createDefaultProject(), audio: {} };
  const record: SyncRecord = {
    account: 'ani',
    localId: open.project.id,
    project: 'cloud',
    link: newId(),
    base: '',
    sent: '',
    ...(await describe(open)),
  };
  const store = {
    ...browserStore,
    change: async (old: SyncRecord, patch: Partial<SyncRecord>) => ({ ...old, ...patch }),
  };
  const api = cloudApi('ani', async () => {
    throw new Error('offline');
  });
  const song = new SongSync(store, api, record);
  return { open, record, store, api, song };
}

test('a lost response survives restart with the exact UUID, edits follow the acknowledged version', async () => {
  const { open, store, api, song } = await fixture();
  assert.equal(await song.run(), 'waiting');
  const attempt = structuredClone(song.record.attempt);
  assert.ok(attempt);
  open.project.song.title = 'Second version';
  await song.edited(open);
  const restarted = new SongSync(store, api, structuredClone(song.record));
  const requests: Attempt[] = [];
  api.save = async (_id, body) => {
    requests.push(body);
    return { head: body.id };
  };
  assert.equal(await restarted.run(), 'waiting');
  assert.deepEqual(requests, [attempt]);
  assert.equal(await restarted.run(), 'synced');
  assert.equal(requests[1].parent, attempt.id);
  assert.notEqual(requests[1].id, attempt.id);
  assert.equal(requests[1].song.title, 'Second version');
  assert.equal(restarted.pending, false);
});

for (const same of [true, false]) {
  test(
    'edits during conflict download survive a ' + (same ? 'matching' : 'different') + ' head',
    async () => {
      const { open, record, api, song } = await fixture();
      const head = newId();
      const download = deferred();
      const resume = deferred();
      api.save = async () => {
        throw new SyncError('rejected', 'VERSION_CONFLICT', { head });
      };
      api.revision = async () => {
        download.resolve();
        await resume.promise;
        const content = structuredClone(record.local);
        if (!same) content.song.title = 'Remote only';
        return { schema: 1, createdAt: '', content };
      };
      const run = song.run();
      await download.promise;
      open.project.song.title = 'Still editing';
      await song.edited(open);
      resume.resolve();
      assert.equal(await run, same ? 'waiting' : 'conflict');
      assert.equal(song.record.local.song.title, 'Still editing');
      assert.equal(song.record.base, same ? head : '');
      assert.equal(song.record.conflict, same ? undefined : head);
      assert.equal(song.pending, same);
      if (!same) assert.equal(await song.run(), 'conflict');
    },
  );
}

test('a slow autosave cannot overwrite a later acknowledgement or lose the latest edit', async () => {
  const { open, store, api, song } = await fixture();
  const saving = deferred();
  const proceed = deferred();
  const upload = deferred();
  const sent = deferred();
  store.change = async (old, patch) => {
    if (patch.local) {
      saving.resolve();
      await proceed.promise;
    }
    return { ...old, ...patch };
  };
  api.save = async (_id, body) => {
    upload.resolve();
    await sent.promise;
    return { head: body.id };
  };
  const run = song.run();
  await upload.promise;
  open.project.song.title = 'New edit';
  const edit = song.edited(open);
  await saving.promise;
  sent.resolve();
  proceed.resolve();
  await edit;
  assert.equal(await run, 'waiting');
  assert.ok(song.record.base);
  assert.equal(song.record.local.song.title, 'New edit');
  assert.equal(await song.run(), 'synced');
});

test('quota, stale account, and deletion are distinct from retryable outages', async () => {
  const { song, api } = await fixture();
  api.save = async () => {
    throw new SyncError('rejected', 'STORAGE_QUOTA_EXCEEDED');
  };
  assert.equal(await song.run(), 'quota');
  assert.equal(song.record.attempt, undefined);
  api.save = async () => {
    throw new SyncError('signed-out');
  };
  assert.equal(await song.run(), 'signed-out');
  assert.ok(song.record.attempt);
  api.save = async () => {
    throw new SyncError('removed');
  };
  assert.equal(await song.run(), 'removed');
  assert.equal(song.pending, false);
  assert.equal(await song.run(), 'removed');
});

test('sync waits for idle, coalesces wakeups, backs off to five minutes and never polls', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let runs = 0;
  let retry = false;
  const target = new EventTarget();
  const page = new EventTarget();
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  async function after(seconds: number) {
    const before = runs;
    t.mock.timers.tick(seconds * 1000);
    await settle();
    return runs - before;
  }
  const schedule = scheduleSync(
    async () => {
      runs++;
      return retry;
    },
    target,
    page,
  );
  await settle();
  assert.equal(runs, 1);
  assert.equal(await after(3600), 0);
  schedule.edited();
  assert.equal(await after(9), 0);
  schedule.edited();
  assert.equal(await after(9), 0);
  assert.equal(await after(1), 1);
  retry = true;
  page.dispatchEvent(new Event('visibilitychange'));
  await settle();
  for (const delay of [5, 10, 20, 40, 80, 160, 300, 300]) {
    assert.equal(await after(delay - 1), 0);
    assert.equal(await after(1), 1);
  }
  retry = false;
  const before = runs;
  for (let i = 0; i < 3; i++) target.dispatchEvent(new Event('online'));
  await settle();
  assert.equal(runs - before, 2);
  assert.equal(await after(3600), 0);
  schedule.edited();
  schedule.stop();
  target.dispatchEvent(new Event('online'));
  assert.equal(await after(3600), 0);
});

test('an evicted clip leaves the cue text and every other edit in the next revision', async () => {
  const { song, api, store, open } = await fixture();
  const frame = Buffer.alloc(384);
  frame.set([0xff, 0xfb, 0x94, 0]);
  const cue = { ...defaultCue(open.project.song.sections[0].id), text: 'Go', audioKey: 'one' };
  open.project.song.cues.push(cue);
  await song.edited({
    ...open,
    audio: { one: { base64: frame.toString('base64'), mimeType: 'audio/mpeg' } },
  });
  store.audio = async () => undefined;
  api.save = async (_project, body) => {
    if (body.clips.one)
      throw new SyncError('rejected', 'MISSING_CLIPS', { missing: [body.clips.one] });
    return { head: body.id };
  };
  assert.equal(await song.run(), 'waiting');
  assert.equal(await song.run(), 'synced');
  assert.equal(song.record.local.song.cues[0].text, 'Go');
  assert.deepEqual(song.record.local.clips, {});
  assert.equal(cue.audioKey, 'one');
});

test('a rejected resolution keeps the conflict and a lost acknowledgement retries the same choice', async () => {
  const { song, api } = await fixture();
  const head = newId();
  song.record.conflict = head;
  api.save = async () => {
    throw new SyncError('rejected', 'STORAGE_QUOTA_EXCEEDED');
  };
  await assert.rejects(song.resolve(head, true), /STORAGE_QUOTA_EXCEEDED/);
  assert.equal(song.record.conflict, head);
  assert.equal(song.pending, false);
  const requests: Attempt[] = [];
  api.save = async (_id, body) => {
    requests.push(body);
    if (requests.length === 1) throw new SyncError('waiting');
    return { head: body.id };
  };
  await assert.rejects(song.resolve(head, true), /waiting/);
  assert.equal(song.pending, true);
  assert.equal(await song.run(), 'synced');
  assert.equal(requests[0].parent, head);
  assert.equal(requests[0].resolved, true);
  assert.deepEqual(requests[1], requests[0]);
  assert.equal(song.record.conflict, undefined);
});
