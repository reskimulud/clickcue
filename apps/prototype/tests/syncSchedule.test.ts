import assert from 'node:assert/strict';
import test from 'node:test';
import type { SyncStatus } from '../src/songSync';
import { scheduleSync } from '../src/syncSchedule';

test('sync runs after edits and on return, retries more slowly and never polls', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let runs = 0;
  let next: SyncStatus | Error = 'synced';
  const sync = {
    status: 'synced' as SyncStatus,
    run: async () => {
      runs++;
      if (next instanceof Error) throw next;
      return next;
    },
  };
  const [window, document] = [new EventTarget(), new EventTarget()];
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  async function after(seconds: number) {
    const before = runs;
    t.mock.timers.tick(seconds * 1000);
    await settle();
    return runs - before;
  }

  const schedule = scheduleSync(sync, window, document);
  await settle();
  assert.equal(runs, 1);
  assert.equal(await after(60 * 60), 0);

  schedule.edited();
  assert.equal(await after(9), 0);
  schedule.edited();
  assert.equal(await after(9), 0);
  assert.equal(await after(1), 1);

  next = 'waiting';
  document.dispatchEvent(new Event('visibilitychange'));
  await settle();
  for (const delay of [5, 10, 20, 40, 80, 160, 300, 300]) {
    assert.equal(await after(delay - 1), 0);
    assert.equal(await after(1), 1);
  }
  next = new Error('Storage is full.');
  assert.equal(await after(300), 1);
  next = 'conflict';
  window.dispatchEvent(new Event('online'));
  await settle();
  assert.equal(await after(60 * 60), 0);

  schedule.edited();
  schedule.stop();
  window.dispatchEvent(new Event('online'));
  assert.equal(await after(60 * 60), 0);
});
