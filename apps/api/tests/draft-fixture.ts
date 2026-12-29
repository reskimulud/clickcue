import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { setup } from './mcp-fixture.js';

export const tempo = (bpm: number) => ({ action: 'update_section', id: 'verse', bpm });

export async function start(t: TestContext) {
  const ctx = await setup(t);
  const { a, assistant, id, path, db } = ctx;
  const bot = assistant();
  await bot.connect(a, [id], true);
  const { head: version } = await db.project.findUniqueOrThrow({ where: { id } });
  const propose = (bpm: number) =>
    bot.call('propose_changes', { song: id, version, changes: [tempo(bpm)] });
  const list = async () => {
    const response = await a.send(path + '/drafts');
    assert.equal(response.statusCode, 200);
    return response.json() as {
      id: string;
      version: string;
      changes: unknown;
      client: string;
      name: string;
    }[];
  };
  const answer = (digest: unknown, user = a) =>
    user.send(path + '/drafts/' + digest + '/answer', {});
  return { ...ctx, bot, version, propose, list, answer };
}
