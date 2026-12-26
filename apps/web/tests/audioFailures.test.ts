import assert from 'node:assert/strict';
import test from 'node:test';
import { getEventListeners } from 'node:events';
import { AudioClock, setup, reference } from './audioClock';

for (const state of ['suspended', 'interrupted', 'closed']) {
  test('context ' + state + ' cancels count-in without ending or auto-restarting', async (t) => {
    const { engine, clock, options, ticks, frames, advance } = setup(t);
    let interrupted = 0;
    options.countIn = true;
    options.onInterrupted = () => interrupted++;
    options.onEnded = () => assert.fail('not a natural end');
    await engine.start(options, clock.asContext());
    assert.equal(clock.starts.length, 4);
    clock.change(state);
    clock.change('running');
    advance(60);
    assert.equal(interrupted, 1);
    assert.equal(ticks.size + frames.size, 0);
    assert.equal(clock.disconnected, 4);
    assert.equal(clock.starts.length, 4);
    assert.equal(getEventListeners(clock, 'statechange').length, 0);
  });
}
for (const mode of ['rejected', 'stalled', 'suspended']) {
  test('resume ' + mode + ' reports an unavailable context', async (t) => {
    const { engine, clock, options } = setup(t);
    clock.state = 'suspended';
    if (mode === 'rejected')
      clock.resume = async () => {
        throw new Error('private');
      };
    if (mode === 'stalled') {
      t.mock.timers.enable({ apis: ['setTimeout'] });
      clock.resume = () => new Promise<void>(() => {});
    }
    const startup = engine.start(options, clock.asContext());
    if (mode === 'stalled') t.mock.timers.tick(8001);
    await assert.rejects(startup, { message: 'context' });
    assert.equal(clock.decodeCount, 0);
    assert.equal(clock.closed, 1);
  });
}

test('stop while unlocking ignores late resume failure', async (t) => {
  const { engine, clock, options } = setup(t);
  let reject!: () => void;
  clock.resume = () =>
    new Promise<void>((_, fail) => {
      reject = () => fail(new Error('late'));
    });
  const first = engine.start(options, clock.asContext());
  const next = new AudioClock();
  await engine.start(options, next.asContext());
  reject();
  await first;
  assert.equal(clock.starts.length, 0);
  assert.equal(next.closed, 0);
});

test('bad reference has a safe identifier, click only skips cached cues and every file', async (t) => {
  const { engine, clock, options } = setup(t);
  reference(options, 0, 'private');
  const decode = clock.decodeAudioData.bind(clock);
  clock.decodeAudioData = async (bytes) => {
    if (clock.decodeCount) throw new Error('private');
    return decode(bytes);
  };
  await assert.rejects(engine.start(options, clock.asContext()), {
    message: 'reference',
    failure: { kind: 'reference', index: 0 },
  });
  assert.equal(clock.starts.length, 0);
  const click = new AudioClock();
  await engine.start({ ...options, clickOnly: true }, click.asContext());
  assert.equal(click.decodeCount, 0);
  assert.deepEqual(
    click.starts.map((s) => s.type),
    ['click'],
  );
  const normal = new AudioClock();
  await engine.start(options, normal.asContext());
  assert.deepEqual(
    normal.starts.map((s) => s.type),
    ['reference', 'click', 'cue'],
  );
});

test('invalid cue bytes are identified by position, seek skips past failures', async (t) => {
  const { engine, options, clock } = setup(t);
  options.cueAudio.tone!.base64 = '!invalid';
  await assert.rejects(engine.start(options, clock.asContext()), {
    failure: { kind: 'cue', sectionId: options.song.sections[0]!.id, bar: 1, beat: 1 },
  });
  const next = new AudioClock();
  await engine.start({ ...options, startTime: 0.2 }, next.asContext());
  assert.equal(next.decodeCount, 0);
});
