import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioClock, reference, setup } from './audioClock';

test('replay decodes only changed file objects even for matching metadata', async (t) => {
  const { engine, clock, options } = setup(t);
  reference(options, 0, 'one');
  reference(options, 0, 'two');
  await engine.start(options, clock.asContext());
  const first = clock.starts[0]!.buffer;
  const second = clock.starts[1]!.buffer;
  engine.stop();
  options.referenceFiles.one = new Blob(['y']);
  const next = new AudioClock();
  await engine.start(options, next.asContext());
  assert.equal(next.decodeCount, 1);
  assert.notEqual(next.starts[0]!.buffer, first);
  assert.equal(next.starts[1]!.buffer, second);
  const warm = new AudioClock();
  await engine.start(options, warm.asContext());
  assert.equal(warm.decodeCount, 0);
});

test('ended sources are released before Stop and disconnected exactly once', async (t) => {
  const { engine, options, clock } = setup(t);
  const ended: Array<() => void> = [];
  const create = clock.createOscillator.bind(clock);
  clock.createOscillator = () => {
    const node = Object.assign(create(), { onended: null as (() => void) | null });
    ended.push(() => node.onended?.());
    return node;
  };
  reference(options, 0);
  await engine.start(options, clock.asContext());
  assert.equal(ended.length, 3);
  for (const finish of ended) finish();
  assert.equal(clock.disconnected, 3);
  engine.stop();
  assert.equal(clock.disconnected, 3);
});

test('multiple tracks can decode concurrently within a fixed bound', async (t) => {
  const { engine, clock, options } = setup(t);
  options.song.cues = [];
  for (let i = 0; i < 12; i++) reference(options, 0, String(i));
  let peak = 0,
    active = 0;
  const decode = clock.decodeAudioData.bind(clock);
  clock.decodeAudioData = async (bytes) => {
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setImmediate(resolve));
    active--;
    return decode(bytes);
  };
  await engine.start(options, clock.asContext());
  assert.ok(peak > 1 && peak <= 4);
  assert.equal(clock.decodeCount, 12);
  assert.equal(clock.starts.filter((s) => s.type === 'reference').length, 12);
});

test('stop ignores late file reads and prevents queued reads', async (t) => {
  const { engine, clock, options } = setup(t);
  options.song.cues = [];
  let reads = 0;
  for (let i = 0; i < 16; i++) {
    reference(options, 0, String(i));
    options.referenceFiles[i]!.arrayBuffer = async () => {
      reads++;
      await new Promise((resolve) => setImmediate(resolve));
      return new ArrayBuffer(4);
    };
  }
  const start = engine.start(options, clock.asContext());
  await new Promise((resolve) => setImmediate(resolve));
  engine.stop();
  await start;
  assert.ok(reads > 0 && reads <= 4);
  assert.equal(clock.decodeCount, 0);
  assert.equal(clock.starts.length, 0);
});

test('dropping a file releases its cached PCM without invalidating remaining tracks', async (t) => {
  const { engine, clock, options } = setup(t);
  reference(options, 0, 'a');
  reference(options, 0, 'b');
  await engine.start(options, clock.asContext());
  engine.stop();
  engine.retainReferences({ b: options.referenceFiles.b! });
  const replay = new AudioClock();
  await engine.start(options, replay.asContext());
  assert.equal(replay.decodeCount, 1);
  assert.notEqual(replay.starts[0]!.buffer, clock.starts[0]!.buffer);
  assert.equal(replay.starts[1]!.buffer, clock.starts[1]!.buffer);
});

test('a failed batch skips queued files and ignores late sibling decodes', async (t) => {
  const { engine, clock, options } = setup(t);
  options.song.cues = [];
  for (let i = 0; i < 8; i++) reference(options, 0, String(i));
  let started = 0;
  const decode = clock.decodeAudioData.bind(clock);
  clock.decodeAudioData = async (bytes) => {
    if (++started === 1) throw new Error('corrupt');
    await new Promise((resolve) => setImmediate(resolve));
    return decode(bytes);
  };
  await assert.rejects(engine.start(options, clock.asContext()), { message: 'reference' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(started <= 4);
  const next = new AudioClock();
  await engine.start(options, next.asContext());
  assert.equal(next.decodeCount, 8);
});

test('repeated plays, restarts and jumps leave one run at most', async (t) => {
  const { engine, ticks, frames, options } = setup(t);
  options.song.sections.push({ ...options.song.sections[0]!, id: 'next' });
  for (let i = 0; i < 8; i++) reference(options, 0, String(i));
  for (let cycle = 0; cycle < 20; cycle++) {
    const first = new AudioClock();
    await engine.start(options, first.asContext());
    engine.stop();
    assert.equal(ticks.size + frames.size, 0);
    const replay = new AudioClock();
    await engine.start(options, replay.asContext());
    assert.equal(replay.decodeCount, 0);
    const jump = new AudioClock();
    await engine.start({ ...options, startSectionIndex: 1, countIn: true }, jump.asContext());
    assert.equal(replay.disconnected, replay.starts.length);
    assert.equal(replay.closed, 1);
    assert.equal(ticks.size, 1);
    assert.equal(frames.size, 1);
    engine.stop();
    assert.equal(jump.disconnected, jump.starts.length);
    assert.equal(ticks.size + frames.size, 0);
  }
});
