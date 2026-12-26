import assert from 'node:assert/strict';
import test from 'node:test';
import { MeterScheduler } from '../src/lib/meterScheduler';

test('35 meters share one clock, throttle paints and cancel the final frame', (t) => {
  const frames = new Map<number, FrameRequestCallback>();
  let next = 0;
  Object.assign(globalThis, {
    requestAnimationFrame: (fn: FrameRequestCallback) => {
      frames.set(++next, fn);
      return next;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'requestAnimationFrame');
    Reflect.deleteProperty(globalThis, 'cancelAnimationFrame');
  });
  const scheduler = new MeterScheduler();
  const paints = Array<number>(35).fill(0);
  const off = paints.map((_, i) =>
    scheduler.subscribe((ms) => {
      assert.ok(ms > 0);
      paints[i] = paints[i]! + 1;
    }),
  );
  function step(time: number) {
    assert.equal(frames.size, 1);
    const paint = frames.get(next)!;
    frames.delete(next);
    paint(time);
  }
  for (let i = 0; i < 120; i++) step((i * 1000) / 120);
  assert.ok(paints.every((count) => count === 30));
  off[0]!();
  step(3000);
  assert.equal(paints[0], 30);
  assert.equal(paints[1], 31);
  off.forEach((stop) => stop());
  assert.equal(frames.size, 0);
  const stop = scheduler.subscribe(() => {});
  step(3010);
  stop();
  assert.equal(frames.size, 0);
});
