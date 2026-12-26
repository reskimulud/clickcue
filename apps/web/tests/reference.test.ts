import assert from 'node:assert/strict';
import test from 'node:test';
import { computePeaks, decodeReferencePeaks, decodeBase64Duration } from '../src/lib/reference';

function assertPeaks(actual: number[], expected: number[]) {
  assert.equal(actual.length, expected.length);
  actual.forEach((value, index) => {
    assert.ok(Math.abs(value - expected[index]!) < 1e-6, `peak ${index}: ${value}`);
  });
}

test('computePeaks computes peaks per bucket and merges channels', () => {
  assertPeaks(computePeaks([new Float32Array([0.1, -0.5, 0.2, 0.9])], 2), [0.5, 0.9]);

  const stereo = computePeaks([new Float32Array([0.2, 0.1]), new Float32Array([-0.8, 0.3])], 2);
  assertPeaks(stereo, [0.8, 0.3]);
});

test('computePeaks returns zeros for empty audio', () => {
  assert.deepEqual(computePeaks([], 4), [0, 0, 0, 0]);
  assert.deepEqual(computePeaks([new Float32Array(0)], 3), [0, 0, 0]);
});

test('decode a local reference and a rendered cue using the WebKit fallback', async (t) => {
  class Decoder {
    async decodeAudioData(data: ArrayBuffer) {
      assert.deepEqual([...new Uint8Array(data)], [1, 2, 3]);
      return {
        duration: 1.25,
        numberOfChannels: 3,
        getChannelData(index: number) {
          assert.ok(index < 2);
          return Float32Array.from(index === 0 ? [0.25, 0] : [0, -0.5]);
        },
      };
    }
  }
  Object.assign(globalThis, { window: { webkitOfflineAudioContext: Decoder } });
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'window');
  });
  const file = new Blob([new Uint8Array([1, 2, 3])]);
  assert.deepEqual(await decodeReferencePeaks(file, 2), { duration: 1.25, peaks: [0.25, 0.5] });
  assert.equal(await decodeBase64Duration('AQID'), 1.25);
  Object.assign(globalThis, { window: {} });
  await assert.rejects(decodeReferencePeaks(file), /decoder unavailable/);
});
