import assert from 'node:assert/strict';
import test from 'node:test';
import { levelDb, normalizeMix, referenceTarget, songMix, trackTargets } from '../src/lib/mix';

test('normalize gains independently and apply mute without losing fader values', () => {
  const mix = normalizeMix({
    ...songMix(),
    clickGain: 2,
    cueGain: NaN,
    referenceGains: { drums: 1.1, keys: -2 },
    muted: { click: true, cue: false, references: { drums: true } },
  });
  assert.deepEqual(trackTargets(mix), { click: 0, cue: 1 });
  assert.equal(referenceTarget(mix, 'drums'), 0);
  assert.equal(referenceTarget(mix, 'keys'), 0);
  assert.equal(referenceTarget(mix, 'new'), 0.7);
  mix.muted.click = false;
  mix.muted.references.drums = false;
  assert.deepEqual(trackTargets(mix), { click: 1.5, cue: 1 });
  assert.equal(referenceTarget(mix, 'drums'), 1.1);
});

test('RMS meter clamps silence and clipping and measures half scale', () => {
  assert.equal(levelDb(new Float32Array([0, 0])), -60);
  assert.equal(levelDb(new Float32Array([-2, 2])), 0);
  assert.equal(levelDb(new Float32Array([0.5, -0.5])).toFixed(2), '-6.02');
});
