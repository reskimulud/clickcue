import assert from 'node:assert/strict';
import test from 'node:test';
import { createMcpHandler } from '@modelcontextprotocol/server';
import type { AccountDatabase } from '../src/accounts/account-database.js';
import { DraftService } from '../src/mcp/draft.service.js';
import { createTools } from '../src/mcp/tools.js';
import type { Access } from '../src/mcp/mcp.model.js';
import { attempt } from './song-fixture.js';

const access: Access = {
  id: 'grant',
  userId: 'owner',
  clientId: 'app',
  name: 'client',
  projects: ['song'],
  drafts: true,
  speech: false,
};
const proposal = {
  song: 'song',
  version: 'version',
  changes: [{ action: 'update_section' as const, id: 'verse', bpm: 118 }],
};

function fixture() {
  const content = attempt('', { key: 'a'.repeat(64) });
  const project = { id: 'song', title: 'Track', head: 'version' };
  const state = { answer: false, owned: true, privateFailure: false };
  const upserts: unknown[] = [];
  const client = {
    $transaction: (run: (tx: unknown) => unknown) => run(client),
    $queryRaw: () => (state.owned ? [project] : []),
    project: {
      findMany: () => [project],
      findFirst: () =>
        state.owned
          ? { ...project, drafts: [{ digest: 'd', clientId: 'app', changes: proposal.changes }] }
          : null,
    },
    revision: {
      findUnique: () => {
        if (state.privateFailure) throw new Error('private database error');
        return { schema: content.schema, content };
      },
    },
    clip: { findMany: () => [{ hash: content.clips.key, milliseconds: 1000 }] },
    assistantDraft: {
      findFirst: () => proposal,
      findUnique: () => null,
      upsert: (input: unknown) => upserts.push(input),
      deleteMany: () => undefined,
    },
    draftAnswer: {
      findUnique: () => (state.answer ? { expiresAt: new Date(Date.now() + 10000) } : null),
      upsert: () => {
        state.answer = true;
      },
    },
  };
  const drafts = new DraftService({ required: { client } } as unknown as AccountDatabase);
  const handler = createMcpHandler(() => createTools(drafts, access));
  async function call(name: string, args: object = {}) {
    const res = await handler.fetch(
      new Request('https://studio.example.test/mcp', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          'mcp-protocol-version': '2025-11-25',
        },
        body: JSON.stringify({
          id: 1,
          jsonrpc: '2.0',
          method: 'tools/call',
          params: { name, arguments: args },
        }),
      }),
    );
    assert.equal(res.status, 200);
    const line = (await res.text()).split(/\r?\n/).find((entry) => entry.startsWith('data:'));
    assert.ok(line);
    const body = JSON.parse(line.slice(5));
    return JSON.parse(body.result.content[0].text);
  }
  return { call, upserts, drafts, state, content };
}

test('real MCP handlers limit the tool surface, redact errors and leave revisions intact', async () => {
  const { call, state, content, upserts } = fixture();
  const before = structuredClone(content);
  assert.deepEqual(await call('list_songs'), {
    songs: [{ id: 'song', title: 'Track', version: 'version' }],
  });
  const read = await call('read_song', { song: 'song' });
  assert.equal(read.cues[0].seconds, 1);
  assert.deepEqual(read.draft.changes, proposal.changes);
  assert.deepEqual(await call('read_song', { song: 'other' }), { error: 'SONG_NOT_FOUND' });
  const waiting = await call('propose_changes', proposal);
  assert.equal(waiting.status, 'waiting');
  assert.match(waiting.draft, /^[a-f0-9]{64}$/);
  assert.deepEqual(content, before);
  assert.equal(upserts.length, 1);
  const empty = await call('propose_changes', {
    ...proposal,
    changes: [{ action: 'remove_section', id: 'verse' }],
  });
  assert.equal(empty.error, 'INVALID_DRAFT');
  assert.deepEqual(empty.problems, [{ code: 'NO_SECTIONS_LEFT' }]);
  state.privateFailure = true;
  assert.deepEqual(await call('read_song', { song: 'song' }), { error: 'UNAVAILABLE' });
  assert.equal(upserts.length, 1);
});

test('the owner can review and answer but an assistant cannot bypass the version or write permission', async () => {
  const { drafts, state, upserts, content } = fixture();
  const pending = await drafts.waiting('owner', 'song');
  assert.deepEqual(pending, [{ id: 'd', client: 'app', changes: proposal.changes }]);
  await assert.rejects(drafts.propose({ ...access, drafts: false }, proposal), /READ_ONLY/);
  await assert.rejects(drafts.propose(access, { ...proposal, version: 'old' }), /SONG_CHANGED/);
  content.schema = 2;
  await assert.rejects(drafts.read(access, 'song'), /OUTDATED/);
  assert.deepEqual(await drafts.answer('owner', 'song', 'a'.repeat(64)), { success: true });
  assert.equal((await drafts.propose(access, proposal)).status, 'answered');
  assert.equal(upserts.length, 0);
  await assert.rejects(drafts.answer('owner', 'song', 'invalid'));
  state.owned = false;
  await assert.rejects(drafts.answer('other', 'song', 'b'.repeat(64)));
  await assert.rejects(drafts.waiting('other', 'song'));
  await assert.rejects(drafts.read(access, 'song'), /SONG_NOT_FOUND/);
});
