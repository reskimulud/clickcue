import assert from 'node:assert/strict';
import test from 'node:test';
import { syncReferenceScroll } from '../src/lib/referenceScroll';

test('reference heads and waveforms can each drive vertical scrolling', () => {
  const heads = { scrollTop: 120 };
  const lanes = { scrollTop: 0 };
  syncReferenceScroll(heads, lanes);
  assert.equal(lanes.scrollTop, 120);

  // The user changes direction over the waveform before the mirrored event arrives.
  lanes.scrollTop = 48;
  syncReferenceScroll(lanes, heads);
  assert.equal(heads.scrollTop, 48);
});

test('a delayed mirrored event does not undo newer wheel movement', () => {
  const heads = { scrollTop: 8 };
  const lanes = { scrollTop: 0 };
  syncReferenceScroll(heads, lanes);
  heads.scrollTop = 16;
  syncReferenceScroll(lanes, heads);
  assert.equal(heads.scrollTop, 16);
  syncReferenceScroll(heads, lanes);
  assert.equal(lanes.scrollTop, 16);
});
