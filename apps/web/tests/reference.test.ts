import assert from 'node:assert/strict';
import test from 'node:test';
import { computePeaks } from '../src/lib/reference';

function assertPeaks(actual: number[], expected: number[]) {
  assert.equal(actual.length, expected.length);
  actual.forEach((value, index) => {
    assert.ok(Math.abs(value - expected[index]!) < 1e-6, `peak ${index}: ${value}`);
  });
}

test('computePeaks menghitung puncak per bucket dan menggabungkan kanal', () => {
  assertPeaks(computePeaks([new Float32Array([0.1, -0.5, 0.2, 0.9])], 2), [0.5, 0.9]);

  const stereo = computePeaks(
    [new Float32Array([0.2, 0.1]), new Float32Array([-0.8, 0.3])],
    2,
  );
  assertPeaks(stereo, [0.8, 0.3]);
});

test('computePeaks mengembalikan nol untuk audio kosong', () => {
  assert.deepEqual(computePeaks([], 4), [0, 0, 0, 0]);
  assert.deepEqual(computePeaks([new Float32Array(0)], 3), [0, 0, 0]);
});
