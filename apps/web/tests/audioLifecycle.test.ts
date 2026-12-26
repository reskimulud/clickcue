import assert from 'node:assert/strict';
import test from 'node:test';
import { getEventListeners } from 'node:events';
import { AudioClock, setup, reference } from './audioClock';

for (const action of ['stop', 'restart', 'jump']) {
  for (const failure of [false, true]) {
    test(`late reference ${failure ? 'failure' : 'success'} after ${action}`, async (t) => {
      const { engine, options, clock, ticks, frames } = setup(t);
      options.song.cues = [];
      options.cueAudio = {};
      options.song.sections.push({ ...options.song.sections[0]!, id: 'next' });
      reference(options, 0);
      const pending = deferred<AudioBuffer>();
      const entered = deferred<void>();
      clock.decodeAudioData = () => {
        entered.resolve();
        return pending.promise;
      };
      const old = engine.start(options, clock.asContext());
      await entered.promise;
      const next = new AudioClock();
      if (action === 'stop') engine.stop();
      else {
        options.startSectionIndex = action === 'jump' ? 1 : 0;
        await engine.start(options, next.asContext());
      }
      if (failure) pending.reject(new Error('late'));
      else pending.resolve({ duration: 120 } as AudioBuffer);
      await old;
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(clock.starts.length, 0);
      assert.equal(clock.closed, 1);
      assert.equal(next.closed, 0);
      assert.equal(ticks.size, action === 'stop' ? 0 : 1);
      assert.equal(frames.size, ticks.size);
      const replay = new AudioClock();
      await engine.start(options, replay.asContext());
      assert.equal(replay.decodeCount, action === 'stop' ? 1 : 0);
      if (action !== 'stop') assert.equal(replay.starts[0]!.buffer, next.starts[0]!.buffer);
    });
  }
}

test('stop disposes scheduled sources and stale callbacks cannot end a new run', async (t) => {
  const { engine, clock, options, ticks, frames } = setup(t);
  let calls = 0;
  options.onPosition = options.onEnded = () => calls++;
  await engine.start(options, clock.asContext());
  const stale = [...ticks.values(), ...frames.values()];
  const next = new AudioClock();
  await engine.start(options, next.asContext());
  clock.currentTime = 999;
  for (const callback of stale) callback();
  assert.equal(calls, 0);
  assert.equal(clock.disconnected, clock.starts.length);
  assert.equal(next.closed, 0);
  engine.stop();
  engine.stop();
  assert.equal(ticks.size + frames.size, 0);
  assert.equal(next.closed, 1);
  assert.equal(getEventListeners(next, 'statechange').length, 0);
});

test('a corrupt rendered cue must surface during startup', async (t) => {
  const { engine, clock, options } = setup(t);
  clock.decodeAudioData = async () => {
    throw new Error('private');
  };
  await assert.rejects(engine.start(options, clock.asContext()), { name: 'PlaybackError' });
  assert.equal(clock.starts.length, 0);
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

for (const failure of [true, false]) {
  test('late cue decode after interruption, rejection=' + failure, async (t) => {
    const { engine, clock, options } = setup(t);
    const entered = deferred<void>();
    const result = deferred<AudioBuffer>();
    clock.decodeAudioData = () => {
      entered.resolve();
      return result.promise;
    };
    let interruptions = 0;
    options.onInterrupted = () => interruptions++;
    const old = engine.start(options, clock.asContext());
    await entered.promise;
    clock.change('interrupted');
    assert.equal(interruptions, 1);
    const next = new AudioClock();
    await engine.start(options, next.asContext());
    if (failure) result.reject(new Error('late'));
    else result.resolve({ duration: 5 } as AudioBuffer);
    await old;
    assert.equal(clock.starts.length, 0);
    assert.equal(next.closed, 0);
    const replay = new AudioClock();
    await engine.start(options, replay.asContext());
    assert.equal(replay.starts[1]!.buffer, next.starts[1]!.buffer);
    assert.equal(replay.decodeCount, 0);
  });
}
