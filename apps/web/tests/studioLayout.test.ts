import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getTrackLayout,
  REF_LANE_HEIGHT,
  CUE_ROW_STEP,
} from '../src/components/studio/editor/trackLayout';
import type { Timeline } from '../src/lib/timeline';
import { defaultCue, type ReferenceTrack } from '../src/lib/types';

const empty: Timeline = { spans: [], clicks: [], cues: [], duration: 0 };
const track: ReferenceTrack = {
  name: 'drums.wav',
  size: 100,
  sha256: 'drums',
  offset: 2,
  gain: 0.7,
};

test('reserve one reference row for an empty project and cap the list at three rows', () => {
  const layout = (count: number) =>
    getTrackLayout(
      empty,
      Array.from({ length: count }, (_, i) => ({ ...track, sha256: String(i) })),
      {},
      {},
      40,
      'Cue',
    );
  assert.equal(layout(0).refListHeight, REF_LANE_HEIGHT);
  assert.equal(layout(2).refListHeight, 2 * REF_LANE_HEIGHT);
  assert.equal(layout(8).refListHeight, 3 * REF_LANE_HEIGHT);
  assert.equal(layout(0).fixedTrackHeight, layout(8).fixedTrackHeight);
});

test('center a single cue row and reserve mixer space only on wide layouts', () => {
  const cues = [{ time: 0, cue: defaultCue('verse') }];
  for (const [layout, laneHeight, cueHeight, inset] of [
    ['wide', 80, 80, 16],
    ['compact', 52, 54, 3],
    ['tablet', 68, 54, 3],
    ['landscape', 56, 54, 3],
    ['phone', 56, 54, 3],
  ] as const) {
    const result = getTrackLayout({ ...empty, cues }, [track], {}, {}, 40, 'Cue', layout);
    assert.equal(result.metrics.click, laneHeight, layout);
    assert.equal(result.refListHeight, laneHeight, layout);
    assert.equal(result.cueLaneHeight, cueHeight, layout);
    assert.equal(result.cueInset, inset, layout);
  }
});

test('overlapping rendered cues stack and reuse the first row after the gap', () => {
  const cues = [0, 0.5, 1.06].map((time) => ({
    time,
    cue: { ...defaultCue('verse'), audioKey: 'voice' },
  }));
  const layout = getTrackLayout({ ...empty, cues }, [], {}, { voice: 1 }, 100, 'Cue');
  assert.deepEqual(
    layout.cueItems.map((item) => item.row),
    [0, 1, 0],
  );
  assert.equal(layout.cueLaneHeight, 2 * CUE_ROW_STEP + 6);
  assert.equal(layout.cueInset, 3);
  assert.equal(layout.cueItems[0]!.width, 100);
});

test('the scrollable area fits the furthest reference or cue at the current zoom', () => {
  const peaks = { drums: { duration: 10, peaks: [] } };
  const cues = [{ time: 9, cue: { ...defaultCue('verse'), audioKey: 'voice' } }];
  const timeline = { ...empty, cues, duration: 10 };
  assert.equal(getTrackLayout(timeline, [track], peaks, {}, 40, 'Cue').contentWidth, 12 * 40 + 80);
  assert.equal(
    getTrackLayout(timeline, [track], peaks, { voice: 5 }, 80, 'Cue').contentWidth,
    14 * 80 + 80,
  );
  assert.equal(getTrackLayout(empty, [], {}, {}, 40, 'Cue').contentWidth, 320);
});
