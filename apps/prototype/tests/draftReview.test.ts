import assert from 'node:assert/strict';
import test from 'node:test';
import { assistantApi } from '../src/assistantApi';
import { replaceSong, reviewDrafts, type Device as Studio } from '../src/draftReview';
import type { Loaded } from '../src/songContent';
import { startAssistants } from './assistant';
import { Device, twoDevices } from './device';

const studio = (device: Device): Studio => ({
  options: device.options,
  saved: () => Promise.resolve(device.song),
  save: (song) => Promise.resolve(void (device.song = structuredClone(song))),
});
const api = ({ browser }: Device) => assistantApi(browser.account, browser.fetch);
const review = async (device: Device) => (await reviewDrafts(studio(device), api(device)))!;
const words = ({ song }: Device) => song.project.song.cues.map(({ text }) => text);

/** Two devices with the same song, and a draft that changes its only cue. */
async function start(t: Parameters<typeof startAssistants>[0]) {
  const service = await startAssistants(t);
  const { laptop, tablet } = await twoDevices(service.browser);
  const project = laptop.sync!.record.project;
  const app = service.assistant();
  await app.connect(laptop.browser, { songs: [project] });
  const [cue] = laptop.song.project.song.cues;
  const change = { action: 'update_cue', id: cue.id, text: 'Bridge' };
  const propose = () => app.propose(project, [change]);
  assert.equal((await propose()).status, 'waiting');
  const versions = () => service.rows('revision').length;
  return { ...service, laptop, tablet, project, app, propose, versions };
}

test('looking at a draft writes nothing on the device or in the cloud', async (t) => {
  const { laptop, rows } = await start(t);
  const state = () =>
    structuredClone([
      ...['project', 'revision', 'clip', 'draft', 'answer', 'speech', 'assistant'].map(rows),
      ...[[...laptop.records], [...laptop.audio], laptop.song, laptop.sent],
    ]);
  const before = state();
  const { reviews } = await review(laptop);
  assert.deepEqual(state(), before);
  assert.equal(reviews[0].status, 'ready');
  assert.equal(reviews[0].after!.project.song.cues[0].text, 'Bridge');
  assert.deepEqual(words(laptop), ['Reff']);
});

test('accepting makes one version and undoing brings the old song back', async (t) => {
  const { laptop, tablet, project, versions } = await start(t);
  const { before, reviews } = await review(laptop);
  const [{ draft, after }] = reviews;
  const count = versions();
  assert.equal(await replaceSong(studio(laptop), before, after!), 'synced');
  await api(laptop).answerDraft(project, draft.id);
  assert.equal(versions(), count + 1);
  assert.deepEqual(words(laptop), ['Bridge']);
  // The words changed, so the old recording must not speak for them.
  assert.equal(laptop.song.project.song.cues[0].audioKey, undefined);
  assert.deepEqual((await review(laptop)).reviews, []);
  assert.equal(await tablet.sync!.run(), 'update');

  assert.equal(await replaceSong(studio(laptop), after!, before), 'synced');
  assert.equal(versions(), count + 2);
  assert.deepEqual(laptop.song.project.song, before.project.song);
  assert.deepEqual(laptop.song.audio, before.audio);
});

test('an accepted draft waits for the connection like any other edit', async (t) => {
  const { laptop, versions } = await start(t);
  const { before, reviews } = await review(laptop);
  const count = versions();
  laptop.network = 'offline';
  assert.equal(await replaceSong(studio(laptop), before, reviews[0].after!), 'waiting');
  assert.deepEqual(words(laptop), ['Bridge']);
  // Studio opens the song later and sends it from there.
  await laptop.load(laptop.song);
  laptop.network = 'response-lost';
  assert.equal(await laptop.sync!.run(), 'waiting');
  assert.equal(await laptop.sync!.run(), 'synced');
  assert.equal(versions(), count + 1);
});

test('a draft never lands on a song that changed after it was read', async (t) => {
  const { laptop, tablet, propose } = await start(t);
  const { before, reviews } = await review(laptop);
  const status = async (device: Device) =>
    (await review(device)).reviews.map((item) => item.status);

  // An edit in another tab, between looking and accepting.
  await laptop.edit({ title: 'Closing' });
  const edited = structuredClone(laptop.song);
  assert.equal(await replaceSong(studio(laptop), before, reviews[0].after!), 'changed');
  assert.deepEqual(laptop.song, edited);
  assert.deepEqual(await status(laptop), ['outdated']);
  assert.equal(await laptop.sync!.run(), 'synced');
  assert.deepEqual(await status(laptop), ['outdated']);
  assert.deepEqual(await status(tablet), ['outdated']);

  // A new draft for the newer version waits until the tablet has loaded it.
  await propose();
  assert.deepEqual(await status(tablet), ['update']);
  assert.deepEqual(await status(laptop), ['ready']);
  await tablet.load(await tablet.sync!.update());
  assert.deepEqual(await status(tablet), ['ready']);
});

test('a draft that was replaced while it was on screen is answered as it was seen', async (t) => {
  const { laptop, project, app } = await start(t);
  const { before, reviews } = await review(laptop);
  const [cue] = before.project.song.cues;
  await app.propose(project, [{ action: 'update_cue', id: cue.id, text: 'Outro' }]);
  // Rejecting the old one does not end the new one, which nobody looked at yet.
  await api(laptop).answerDraft(project, reviews[0].draft.id);
  const next = (await review(laptop)).reviews;
  assert.deepEqual(
    next.map(({ after }) => after!.project.song.cues[0].text),
    ['Outro'],
  );
  // Accepting the old one applies exactly what was shown, and the new one no longer fits.
  assert.equal(await replaceSong(studio(laptop), before, reviews[0].after!), 'synced');
  assert.deepEqual(words(laptop), ['Bridge']);
  assert.equal((await review(laptop)).reviews[0].status, 'outdated');
});

test('a change that arrives during accepting asks which version to keep', async (t) => {
  const { laptop, tablet } = await start(t);
  const { before, reviews } = await review(laptop);
  await tablet.edit({ title: 'Closing' });
  assert.equal(await tablet.sync!.run(), 'synced');
  assert.equal(await replaceSong(studio(laptop), before, reviews[0].after!), 'conflict');
  assert.deepEqual(words(laptop), ['Bridge']);
});

test('a draft that the open app cannot apply can still be removed', async (t) => {
  const { laptop, project, database } = await start(t);
  database.exec(`update draft set changes = '[{"action":"remove_cue","id":"gone"}]'`);
  const { reviews } = await review(laptop);
  assert.deepEqual([reviews[0].status, reviews[0].after], ['outdated', undefined]);
  await api(laptop).answerDraft(project, reviews[0].draft.id);
  assert.deepEqual((await review(laptop)).reviews, []);
});

test('songs without sync have no drafts and cannot be replaced', async (t) => {
  const { browser } = await startAssistants(t);
  const device = new Device(browser());
  await device.browser.signIn('ani');
  assert.equal(await reviewDrafts(studio(device), api(device)), undefined);
  const song: Loaded = structuredClone(device.song);
  assert.equal(await replaceSong(studio(device), song, song), 'changed');
  const other = { ...song, project: { ...song.project, id: 'other' } };
  assert.equal(await replaceSong(studio(device), other, song), 'changed');
});
