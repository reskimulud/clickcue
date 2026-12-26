import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { WaveformQueue, type Waveforms } from '../src/lib/waveformQueue';
import { decodeLimit } from '../src/lib/decodeQueue';

const flush = () => new Promise((resolve) => setImmediate(resolve));
const file = (id: number) => new File([new Uint8Array([id])], 'same.wav');
function setup(t: TestContext) {
  const jobs: Array<() => void> = [];
  class Decoder {
    async decodeAudioData(bytes: ArrayBuffer) {
      await new Promise<void>((resolve) => jobs.push(resolve));
      const duration = new Uint8Array(bytes)[0];
      if (!duration) throw new Error('corrupt');
      return { duration, numberOfChannels: 1, getChannelData: () => new Float32Array([0.5]) };
    }
  }
  Object.assign(globalThis, { window: {}, OfflineAudioContext: Decoder });
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'OfflineAudioContext');
    Reflect.deleteProperty(globalThis, 'window');
  });
  const snapshots: Waveforms[] = [];
  const queue = new WaveformQueue((value) => snapshots.push(value));
  return { jobs, queue, snapshots, latest: () => snapshots.at(-1)! };
}

test('bounded waveform work yields to startup and drops removed queued files', async (t) => {
  const { queue, jobs, latest } = setup(t);
  const files = Object.fromEntries(Array.from({ length: 32 }, (_, i) => [i, file(i + 1)]));
  queue.sync(files, false);
  await flush();
  assert.equal(jobs.length, 4);
  queue.sync(files, true);
  for (const finish of jobs) finish();
  await flush();
  assert.equal(jobs.length, 4);
  assert.equal(Object.keys(latest().waveforms).length, 4);
  queue.sync({ 0: files[0]!, 5: files[5]! }, false);
  await flush();
  assert.equal(jobs.length, 5);
  jobs[4]!();
  await flush();
  assert.deepEqual(Object.keys(latest().waveforms), ['0', '5']);
  assert.deepEqual(latest().waveformBusy, {});
  queue.sync({}, false);
  assert.deepEqual(latest().waveforms, {});
});

test('replaced waveform completion cannot overwrite newer data or clear its busy flag', async (t) => {
  const { queue, jobs, snapshots, latest } = setup(t);
  queue.sync({ a: file(1) }, false);
  await flush();
  const replacement = file(2);
  queue.sync({ a: replacement }, false);
  await flush();
  jobs[0]!();
  await flush();
  assert.deepEqual(latest().waveformBusy, { a: true });
  jobs[1]!();
  await flush();
  assert.equal(latest().waveforms.a!.duration, 2);
  queue.sync({ a: replacement, b: file(0) }, false);
  await flush();
  jobs[2]!();
  await flush();
  assert.deepEqual(latest().waveformBusy, {});
  assert.equal(jobs.length, 3);
  queue.sync({ c: file(3) }, false);
  await flush();
  const count = snapshots.length;
  queue.clear();
  jobs[3]!();
  await flush();
  assert.equal(snapshots.length, count);
});

test('large inputs use fewer concurrent readers', () => {
  assert.equal(decodeLimit({ a: file(1) }), 4);
  assert.equal(decodeLimit({ a: new Blob([new Uint8Array(8 * 2 ** 20 + 1)]) }), 2);
});
