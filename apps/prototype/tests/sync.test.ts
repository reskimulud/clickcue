import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createDefaultProject } from '../../web/src/lib/types';
import { SongSync } from '../src/songSync';
import { startAccounts } from './browser';
import { Device, mp3, twoDevices } from './device';

/** Both devices edit the same version without a connection. */
async function conflict(browser: Parameters<typeof twoDevices>[0]) {
  const devices = await twoDevices(browser);
  const { laptop, tablet } = devices;
  laptop.network = tablet.network = 'offline';
  await laptop.edit({ title: 'Laptop' });
  await tablet.edit({ title: 'Tablet' });
  assert.equal(await laptop.sync!.run(), 'waiting');
  assert.equal(await tablet.sync!.run(), 'waiting');
  laptop.network = tablet.network = 'online';
  assert.equal(await laptop.sync!.run(), 'synced');
  assert.equal(await tablet.sync!.run(), 'conflict');
  assert.equal(tablet.title, 'Tablet');
  return devices;
}

/** The titles of every version the cloud still has of the open song. */
async function versions(device: Device) {
  const { api } = device.options;
  const { project } = device.sync!.record;
  const { revisions } = (await api.project(project)) as unknown as { revisions: { id: string }[] };
  const all = await Promise.all(revisions.map(({ id }) => api.revision(project, id)));
  return all.map(({ content }) => content.song.title).sort();
}

test('a song syncs only after someone turns it on', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const laptop = new Device(browser());
  await laptop.browser.signIn('ani');
  await laptop.edit({ title: 'Private' });
  assert.equal(await SongSync.resume(laptop.options, laptop.song), undefined);
  await SongSync.sendWaiting(laptop.options, '');
  assert.deepEqual([laptop.sent, rows('project')], [[], []]);

  assert.equal(await laptop.enable(), 'synced');
  assert.equal(laptop.sent.length, 2);
  // Turning it on again, also on a device with the same file, uses the same copy.
  const tablet = new Device(browser());
  await tablet.browser.signIn('ani');
  tablet.song = structuredClone(laptop.song);
  assert.equal(await tablet.enable(), 'synced');
  assert.equal(rows('project').length, 1);
});

test('a second device receives the song with its audio and later changes', async (t) => {
  const { laptop, tablet } = await twoDevices((await startAccounts(t)).browser);
  assert.deepEqual(tablet.song.project.song, laptop.song.project.song);
  assert.deepEqual(tablet.audio.get('voice-Reff'), mp3(1));

  await laptop.speak('Bridge', 2);
  assert.equal(await laptop.sync!.run(), 'synced');
  assert.equal(laptop.sent.filter((body) => body.includes(mp3(1).base64)).length, 1);
  // Nothing changes on the tablet until someone asks for the new version.
  assert.equal(await tablet.sync!.run(), 'update');
  assert.equal(tablet.song.project.song.cues.length, 1);
  await tablet.load(await tablet.sync!.update());
  assert.deepEqual(tablet.song.project.song, laptop.song.project.song);
  assert.deepEqual(tablet.audio.get('voice-Bridge'), mp3(2));
  assert.equal(await tablet.sync!.run(), 'synced');
});

test('two offline edits conflict and "mine" keeps the other version in the history', async (t) => {
  const { laptop, tablet } = await conflict((await startAccounts(t)).browser);
  assert.equal(await tablet.sync!.resolve('mine'), undefined);
  assert.equal(await tablet.sync!.run(), 'synced');
  assert.equal(tablet.title, 'Tablet');
  assert.deepEqual(await versions(tablet), ['Laptop', 'Opening', 'Tablet', 'Tablet']);
  assert.equal(await laptop.sync!.run(), 'update');
  await laptop.load(await laptop.sync!.update());
  assert.equal(laptop.title, 'Tablet');
});

test('"theirs" first stores edits made after the conflict', async (t) => {
  const { tablet } = await conflict((await startAccounts(t)).browser);
  await tablet.edit({ title: 'Tablet, later' });
  tablet.network = 'offline';
  await assert.rejects(tablet.sync!.resolve('theirs'), { reason: 'waiting' });
  assert.equal(tablet.title, 'Tablet, later');
  tablet.network = 'online';
  await tablet.load(await tablet.sync!.resolve('theirs'));
  assert.equal(tablet.title, 'Laptop');
  assert.equal(await tablet.sync!.run(), 'synced');
  assert.deepEqual(await versions(tablet), ['Laptop', 'Opening', 'Tablet', 'Tablet, later']);
});

test('"both" continues with the local version as a new song', async (t) => {
  const { laptop, tablet } = await conflict((await startAccounts(t)).browser);
  const original = tablet.song.project.id;
  await tablet.load(await tablet.sync!.resolve('both'));
  assert.equal(tablet.title, 'Tablet (2)');
  assert.notEqual(tablet.song.project.id, original);
  assert.equal(await tablet.sync!.run(), 'synced');
  const titles = (await laptop.options.api.list()).map(({ title }) => title).sort();
  assert.deepEqual(titles, ['Laptop', 'Tablet (2)']);
  await tablet.openFromCloud('Laptop');
  assert.equal(await tablet.sync!.run(), 'synced');
  assert.equal(await laptop.sync!.run(), 'synced');
});

test('the same change on both devices is not a conflict', async (t) => {
  const { laptop, tablet } = await twoDevices((await startAccounts(t)).browser);
  for (const device of [laptop, tablet]) await device.edit({ title: 'Agreed' });
  assert.equal(await laptop.sync!.run(), 'synced');
  assert.equal(await tablet.sync!.run(), 'synced');
});

test('a repeated request after a lost response adds nothing', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const laptop = new Device(browser());
  await laptop.browser.signIn('ani');
  await laptop.speak('Reff', 1);
  laptop.network = 'response-lost';
  // Each try gets one step further: the project, the recording, the version.
  for (let i = 0; i < 3; i++)
    assert.equal(await (i ? laptop.sync!.run() : laptop.enable()), 'waiting');
  laptop.network = 'online';
  assert.equal(rows('revision').length, 1);
  // Studio restarts in between. The outcome is still unknown to it.
  await laptop.load(laptop.song);
  await laptop.edit({ title: 'Edited meanwhile' });
  assert.equal(await laptop.sync!.run(), 'waiting');
  assert.equal(await laptop.sync!.run(), 'synced');
  assert.deepEqual(
    ['project', 'revision', 'clip'].map((table) => rows(table).length),
    [1, 2, 1],
  );
});

test('an outage, a venue sign-in page or a withdrawn service only delays sync', async (t) => {
  const { laptop } = await twoDevices((await startAccounts(t)).browser);
  await laptop.edit({ title: 'Edited' });
  for (const network of ['offline', 'venue-login', 'down', 'withdrawn'] as const) {
    laptop.network = network;
    assert.equal(await laptop.sync!.run(), 'waiting', network);
  }
  laptop.network = 'online';
  assert.equal(await laptop.sync!.run(), 'synced');
});

test('unsent edits wait for their own account', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const { laptop } = await twoDevices(browser);
  const ani = laptop.browser.account;
  laptop.network = 'offline';
  await laptop.edit({ title: 'Not sent yet' });
  await laptop.sync!.run();
  laptop.network = 'online';

  // Another tab switched to Budi before this one noticed.
  await laptop.browser.signIn('budi');
  const before = rows('revision').length;
  assert.equal(await laptop.sync!.run(), 'signed-out');
  // Budi opens the same local song. It is not synced for this account.
  assert.equal(await SongSync.resume(laptop.options, laptop.song), undefined);
  await SongSync.sendWaiting(laptop.options, '');
  assert.deepEqual(await laptop.options.api.list(), []);
  assert.equal(rows('revision').length, before);
  assert.equal(laptop.title, 'Not sent yet');

  await laptop.browser.signIn('ani');
  assert.equal(laptop.browser.account, ani);
  // Studio now shows another song. The closed one is still sent.
  await SongSync.sendWaiting(laptop.options, 'another-song');
  assert.equal((await laptop.options.api.list())[0].title, 'Not sent yet');
});

test('a song changed in another tab or by an older Studio asks instead of overwriting', async (t) => {
  const { laptop } = await twoDevices((await startAccounts(t)).browser);
  const tab = await SongSync.resume(laptop.options, laptop.song);
  const stale = structuredClone(laptop.song);
  await laptop.edit({ title: 'First tab' });
  assert.equal(await laptop.sync!.run(), 'synced');

  stale.project.song.title = 'Second tab';
  await tab!.edited(stale);
  assert.equal(await tab!.run(), 'conflict');

  // The first tab saves its record last, but Studio reloads the second tab's song.
  await laptop.edit({ title: 'First tab again' });
  assert.equal(await laptop.sync!.run(), 'synced');
  await laptop.load(stale);
  assert.equal(await laptop.sync!.run(), 'conflict');
  assert.equal(laptop.title, 'Second tab');
});

test('a late autosave cannot undo a version that was just loaded', async (t) => {
  const { laptop, tablet } = await twoDevices((await startAccounts(t)).browser);
  await laptop.edit({ title: 'Newer' });
  await laptop.sync!.run();
  const [old, sync] = [tablet.song, tablet.sync!];
  const [loaded] = await Promise.all([sync.update(), sync.edited(old)]);
  await sync.edited(old);
  await tablet.load(loaded);
  assert.equal(await tablet.sync!.run(), 'synced');
  assert.equal(tablet.title, 'Newer');
});

test('an edit made while a new version downloads stays and wins over it', async (t) => {
  const { laptop, tablet } = await twoDevices((await startAccounts(t)).browser);
  await laptop.speak('Bridge', 2);
  await laptop.sync!.run();
  const edit = () => tablet.edit({ title: 'Meanwhile' });
  tablet.meanwhile = { path: /revisions/, work: edit };
  assert.equal(await tablet.sync!.update(), undefined);
  assert.equal(tablet.sync!.record.local.song.title, 'Meanwhile');

  // On a slow disk the next edit still waits for an autosave when the version is complete.
  await tablet.edit({ title: 'Opening' });
  const { store } = tablet.sync!['options'];
  const { put } = store;
  store.put = async (record) => {
    await delay(100);
    await put(record);
  };
  let slow: Promise<void> | undefined;
  const begin = () => {
    void tablet.sync!.edited(tablet.song);
    slow = tablet.edit({ title: 'Still typing' });
  };
  tablet.meanwhile = { path: /clips/, work: begin };
  assert.equal(await tablet.sync!.update(), undefined);
  await slow;
  assert.equal(tablet.sync!.record.local.song.title, 'Still typing');
  assert.equal(await tablet.sync!.run(), 'conflict');
});

test('an edit made while a conflict is settled is kept as well', async (t) => {
  const { browser } = await startAccounts(t);
  for (const choice of ['theirs', 'both'] as const) {
    const { laptop, tablet } = await conflict(browser);
    const edit = () => tablet.edit({ title: 'Tablet, later' });
    tablet.meanwhile = { path: /revisions/, work: edit };
    await tablet.load(await tablet.sync!.resolve(choice));
    assert.equal(tablet.title, choice === 'theirs' ? 'Laptop' : 'Tablet, later (2)');
    const stored = ['Laptop', 'Opening', 'Tablet', 'Tablet, later'];
    assert.deepEqual(await versions(laptop), stored, choice);
    await laptop.sync!.removeFromCloud();
  }

  // Both devices agree at first, so the conflict is gone when the edit arrives.
  const { tablet } = await conflict(browser);
  await tablet.edit({ title: 'Laptop' });
  const path = /revisions\/./;
  const edit = () => tablet.edit({ title: 'Tablet, later' });
  tablet.meanwhile = { path, work: () => (tablet.meanwhile = { path, work: edit }) };
  await tablet.load(await tablet.sync!.resolve('theirs'));
  assert.equal(tablet.title, 'Tablet, later');
  assert.equal(await tablet.sync!.run(), 'synced');
});

test('an edit made while a missing recording is dropped is not replaced', async (t) => {
  const { tablet } = await twoDevices((await startAccounts(t)).browser);
  await tablet.speak('Outro', 3);
  let edit: Promise<void> | undefined;
  const { store } = tablet.sync!['options'];
  store.audio = async () => {
    edit ??= tablet.edit({ title: 'Meanwhile' });
    // The edit is being fingerprinted when the engine starts to do the same.
    for (let i = 0; i < 20; i++) await undefined;
    return undefined;
  };
  await tablet.sync!.run();
  await edit;
  assert.equal(tablet.sync!.record.local.song.title, 'Meanwhile');
});

test('deleting the cloud copy or turning sync off leaves every local song alone', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const { laptop, tablet } = await twoDevices(browser);
  const songs = structuredClone([laptop.song, tablet.song]);
  // An autosave that is still running must not turn it on again.
  const autosave = tablet.sync!.edited(tablet.song);
  await tablet.sync!.stop();
  await autosave;
  await tablet.sync!.edited(tablet.song);
  assert.deepEqual([tablet.records.size, rows('project').length], [0, 1]);
  await tablet.enable();

  await laptop.sync!.removeFromCloud();
  assert.equal(rows('revision').length + rows('clip').length, 0);
  assert.equal(await tablet.sync!.run(), 'removed');
  await tablet.edit({ title: 'Still here' });
  assert.equal(await tablet.sync!.run(), 'removed');
  assert.equal(rows('project').length, 0);
  await tablet.edit({ title: 'Opening' });
  assert.deepEqual([laptop.song, tablet.song], songs);
  // Only a new choice puts it back, on each device.
  assert.equal(await laptop.enable(), 'synced');
  assert.equal(await tablet.sync!.run(), 'removed');
  assert.equal(await tablet.enable(), 'synced');
  assert.equal(rows('project').length, 1);
});

test('a missing recording does not block the song', async (t) => {
  const { laptop, tablet } = await twoDevices((await startAccounts(t)).browser);
  await laptop.speak('Outro', 3);
  laptop.audio.delete('voice-Outro');
  assert.equal(await laptop.sync!.run(), 'synced');
  await tablet.sync!.run();
  await tablet.load(await tablet.sync!.update());
  const keys = tablet.song.project.song.cues.map(({ text, audioKey }) => [text, audioKey]);
  assert.deepEqual(keys, [
    ['Reff', 'voice-Reff'],
    ['Outro', undefined],
  ]);
});

test('an app that is too old stops instead of dropping new fields', async (t) => {
  const { browser, database } = await startAccounts(t);
  const { tablet } = await twoDevices(browser);
  database.exec('update project set schema = 2');
  assert.equal(await tablet.sync!.run(), 'outdated');
  await tablet.edit({ title: 'Old app' });
  assert.equal(await tablet.sync!.run(), 'outdated');
  assert.equal(tablet.title, 'Old app');
  tablet.song = {
    project: {
      ...createDefaultProject(),
      song: {
        ...tablet.song.project.song,
        cues: Array(4000).fill({ ...tablet.song.project.song.cues[0], text: 'x'.repeat(300) }),
      },
    },
    audio: {},
  };
  assert.equal(await tablet.enable(), 'rejected');
});
