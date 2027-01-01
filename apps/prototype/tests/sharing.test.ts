import assert from 'node:assert/strict';
import test from 'node:test';
import * as messages from '../src/share/messages';
import { copyShared, prepareShare, readShared, shareLink } from '../src/sharing';
import { startAccounts } from './browser';
import { Device, mp3, twoDevices } from './device';

/** Shares the song that is open on a device, the way the owner's dialog does. */
async function share(device: Device) {
  const { api } = device.options;
  const ready = await prepareShare(device.sync!, api);
  assert.ok(ready.content, ready.status);
  const { code } = await api.share(ready.project, ready.revision, 30);
  return { ...ready, code };
}

async function open(device: Device, code: string) {
  const api = device.shared(code);
  const { content } = await readShared(api);
  return copyShared(api, content, (key) => Promise.resolve(device.audio.get(key)));
}

test('the preview is exactly what the link shows', async (t) => {
  const { browser } = await startAccounts(t);
  const { laptop } = await twoDevices(browser);
  // An edit that was not sent yet goes out before the preview.
  await laptop.edit({ title: 'Ready for the band' });
  const { code, content } = await share(laptop);
  assert.equal(content.song.title, 'Ready for the band');
  await laptop.edit({ title: 'Edited after sharing' });
  await laptop.sync!.run();
  const shared = await readShared(new Device(browser()).shared(code));
  assert.deepEqual(shared.content, content);
  assert.equal(shareLink('https://clickcue.test', code), `https://clickcue.test/shared#${code}`);
});

test('a song that is not synced cannot be shared yet', async (t) => {
  const { laptop, tablet } = await twoDevices((await startAccounts(t)).browser);
  const { api } = tablet.options;
  await laptop.edit({ title: 'Laptop' });
  await laptop.sync!.run();
  // A newer version elsewhere does not block the version on this device.
  assert.equal((await prepareShare(tablet.sync!, api)).content?.song.title, 'Opening');
  await tablet.edit({ title: 'Tablet' });
  assert.deepEqual(await prepareShare(tablet.sync!, api), { status: 'conflict' });
  laptop.network = 'offline';
  await laptop.edit({ title: 'Offline' });
  assert.deepEqual(await prepareShare(laptop.sync!, laptop.options.api), { status: 'waiting' });
});

test('edits to a copy never reach the original', async (t) => {
  const { browser, rows } = await startAccounts(t);
  const { laptop } = await twoDevices(browser);
  const { code, project } = await share(laptop);
  const original = structuredClone(laptop.song);
  const cloud = await laptop.options.api.project(project);

  const guest = new Device(browser());
  await guest.load(await open(guest, code));
  assert.equal(guest.sync, undefined);
  assert.deepEqual(guest.song.project.song, original.project.song);
  assert.notEqual(guest.song.project.id, original.project.id);
  assert.deepEqual(guest.audio.get('voice-Reff'), mp3(1));
  await guest.edit({ title: 'My own version' });

  // Syncing the copy later makes it a separate song of the guest.
  await guest.browser.signIn('budi');
  assert.equal(await guest.enable(), 'synced');
  assert.equal(rows('project').length, 2);

  // The owner can open the link too.
  const twin = new Device(laptop.browser);
  await twin.load(await open(twin, code));
  // Every copy is a song of its own, also two copies from the same link.
  assert.notEqual(twin.song.project.id, guest.song.project.id);
  await twin.edit({ title: 'Owner’s copy' });
  assert.equal(await twin.enable(), 'synced');

  assert.deepEqual(await laptop.options.api.project(project), cloud);
  assert.equal(await laptop.sync!.run(), 'synced');
  assert.deepEqual(laptop.song, original);
});

test('a link that ends during the download delivers nothing', async (t) => {
  const { browser } = await startAccounts(t);
  const { laptop } = await twoDevices(browser);
  const { code, project } = await share(laptop);
  const guest = new Device(browser());
  const api = guest.shared(code);
  const { content } = await readShared(api);
  const { api: owner } = laptop.options;
  const [link] = await owner.shares(project);
  await owner.revoke(project, link.id);
  const nothing = () => Promise.resolve(undefined);
  await assert.rejects(copyShared(api, content, nothing), { reason: 'removed' });
  await assert.rejects(readShared(api), { reason: 'removed' });
  // A copy that was saved earlier needs no link.
  const kept = () => Promise.resolve(mp3(1));
  assert.equal((await copyShared(api, content, kept)).project.song.title, 'Opening');
});

test('a bad connection or an old app is not a dead link', async (t) => {
  const { browser, database } = await startAccounts(t);
  const { laptop } = await twoDevices(browser);
  const { code } = await share(laptop);
  const guest = new Device(browser());
  for (const network of ['offline', 'venue-login', 'down', 'withdrawn'] as const) {
    guest.network = network;
    await assert.rejects(readShared(guest.shared(code)), { reason: 'waiting' }, network);
  }
  guest.network = 'online';
  database.exec('update revision set schema = 2');
  await assert.rejects(readShared(guest.shared(code)), { reason: 'outdated' });
});

test('both languages fill in the same values in the same order', () => {
  const values = (text: string) => text.match(/%[sd]/g);
  for (const [key, text] of Object.entries(messages.en))
    assert.deepEqual(values(messages.id[key as keyof typeof messages.en]), values(text), key);
});
