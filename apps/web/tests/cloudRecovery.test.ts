import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { describe, type Loaded, type SyncStatus } from '../src/lib/songSync';
import { browserStore, LinkChanged, type SyncRecord } from '../src/lib/syncStore';
import { StudioSync } from '../src/lib/studioSync';
import { createDefaultProject, defaultCue, newId } from '../src/lib/types';
import type { History } from '../src/lib/cloudApi';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}

function edit(source: Loaded, title: string): Loaded {
  const copy = structuredClone(source);
  copy.project.song.title = title;
  return copy;
}

async function setup(t: TestContext) {
  const local: Loaded = { project: createDefaultProject(), audio: {} };
  const remote = edit(local, 'Cloud');
  const frame = Buffer.alloc(384);
  frame.set([0xff, 0xfb, 0x94, 0]);
  const base64 = frame.toString('base64');
  remote.project.song.cues.push({
    ...defaultCue(remote.project.song.sections[0].id),
    text: 'Bridge',
    audioKey: 'cue',
  });
  remote.audio.cue = { base64, mimeType: 'audio/mpeg' };
  const content = (await describe(remote)).local;
  const row = await describe(local);
  const record: SyncRecord = {
    ...row,
    link: newId(),
    account: 'ani',
    project: 'cloud',
    localId: local.project.id,
    base: newId(),
    sent: row.digest,
  };
  const project: History = {
    id: 'cloud',
    localId: record.localId,
    schema: 1,
    head: newId(),
    updatedAt: new Date().toISOString(),
    title: 'Cloud',
    revisions: [],
  };
  const started = deferred();
  const release = deferred();
  const ready = deferred();
  const requests: string[] = [];
  const saved: Loaded[] = [];
  const state = { delay: '', current: record, head: project.head, schema: 1, adoptions: 0 };
  async function delay(phase: string) {
    if (state.delay === phase) {
      started.resolve();
      await release.promise;
    }
  }
  t.mock.method(browserStore, 'list', async () => [state.current]);
  t.mock.method(browserStore, 'remember', async () => {});
  t.mock.method(browserStore, 'change', async (old: SyncRecord, patch: Partial<SyncRecord>) => {
    await delay('save');
    return (state.current = { ...old, ...patch });
  });
  t.mock.method(
    browserStore,
    'adopt',
    async (_old: SyncRecord, next: SyncRecord, valid: () => boolean) => {
      await delay('commit');
      if (!valid()) throw new LinkChanged();
      state.adoptions++;
      state.current = next;
    },
  );
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const path = url.split('/').slice(4);
    requests.push(url);
    if (path[0] === 'shares' && init.method === 'GET') return Response.json([]);
    if (path[0] === 'revisions' && init.method === 'GET') {
      await delay('revision');
      return Response.json({
        schema: state.schema,
        createdAt: project.updatedAt,
        content: path[1] === record.base ? row.local : content,
      });
    }
    if (path[0] === 'clips') {
      await delay('clip');
      return Response.json({ base64 });
    }
    if (init.method === 'POST') return new Response('', { status: 503 });
    return Response.json({ ...project, head: state.head, schema: state.schema });
  });
  Object.assign(globalThis, { window: new EventTarget(), document: new EventTarget() });
  const statuses: SyncStatus[] = [];
  const sync = new StudioSync((status) => {
    statuses.push(status);
    if (status === 'update') ready.resolve();
  });
  t.after(() => {
    release.resolve();
    sync.dispose();
    Reflect.deleteProperty(globalThis, 'window');
    Reflect.deleteProperty(globalThis, 'document');
  });
  sync.load(local);
  await sync.session('ani');
  await ready.promise;
  const controller = new AbortController();
  const update = () =>
    sync.recover({ choice: 'update', project }, controller.signal, (next) => {
      saved.push(next);
      sync.load(next);
    });
  return {
    sync,
    update,
    state,
    started,
    release,
    controller,
    requests,
    saved,
    local,
    record,
    project,
    statuses,
  };
}

for (const phase of ['revision', 'clip', 'commit']) {
  test(
    'edits during ' + phase + ' prevent replacement even before the next autosave',
    async (t) => {
      const { sync, update, state, local, started, release, saved } = await setup(t);
      state.delay = phase;
      const pending = update();
      await started.promise;
      sync.track(edit(local, 'New local edit'));
      release.resolve();
      await assert.rejects(pending, LinkChanged);
      await sync.flush();
      assert.equal(state.current.local.song.title, 'New local edit');
      assert.equal(state.adoptions, 0);
      assert.deepEqual(saved, []);
    },
  );
}

test('an outstanding save must finish before adopting and cannot undo a newer version', async (t) => {
  const { sync, update, state, local, started, release, saved, requests } = await setup(t);
  state.delay = 'save';
  sync.track(edit(local, 'Local first'));
  const write = sync.flush();
  await started.promise;
  const pending = update();
  release.resolve();
  await write;
  await assert.rejects(pending, LinkChanged);
  assert.equal(state.current.local.song.title, 'Local first');
  assert.equal(
    requests.some((url) => url.includes('/revisions/')),
    false,
  );
  assert.deepEqual(saved, []);
});

test('replacement immediately tracks the first new edit on its downloaded parent', async (t) => {
  const { sync, update, state, project, saved } = await setup(t);
  await update();
  assert.equal(saved[0].project.song.title, 'Cloud');
  assert.ok(saved[0].audio.cue.base64);
  sync.track(edit(saved[0], 'First edit'));
  await sync.flush();
  assert.equal(state.current.base, project.head);
  assert.equal(state.current.local.song.title, 'First edit');
  assert.equal(state.adoptions, 1);
});

for (const change of ['head', 'schema', 'close', 'session']) {
  test('a change during download leaves the open song alone — ' + change + '', async (t) => {
    const { sync, update, state, started, release, saved, controller } = await setup(t);
    state.delay = 'clip';
    const pending = update();
    await started.promise;
    if (change === 'head') state.head = newId();
    if (change === 'schema') state.schema = 2;
    if (change === 'close') controller.abort();
    if (change === 'session') await sync.session(null);
    release.resolve();
    await assert.rejects(
      pending,
      change === 'schema'
        ? { reason: 'outdated' }
        : change === 'close'
          ? { name: 'AbortError' }
          : LinkChanged,
    );
    assert.equal(state.adoptions, 0);
    assert.deepEqual(saved, []);
  });
}

test('a preview only offers the exact stored version and expires on local edits', async (t) => {
  const { sync, controller, local, requests, record } = await setup(t);
  const preview = await sync.preview(controller.signal);
  assert.equal(preview.content?.song.title, local.project.song.title);
  assert.ok(requests.includes('/account/projects/cloud/revisions/' + record.base));
  assert.ok(preview.create);
  sync.track(edit(local, 'New edit'));
  assert.throws(() => preview.create!(7), LinkChanged);
  assert.equal(requests.filter((path) => path.endsWith('/shares')).length, 1);
});

test('edits during preview invalidate the revision before any link can be offered', async (t) => {
  const { sync, controller, local, started, release, state } = await setup(t);
  state.delay = 'revision';
  const pending = sync.preview(controller.signal);
  await started.promise;
  sync.track(edit(local, 'Never preview the wrong title'));
  release.resolve();
  await assert.rejects(pending, LinkChanged);
});
