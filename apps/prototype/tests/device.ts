import assert from 'node:assert/strict';
import {
  createDefaultProject,
  defaultCue,
  type CueAudio,
  type Song,
} from '../../web/src/lib/types';
import { cloudApi, sharedApi } from '../src/cloudApi';
import type { Loaded } from '../src/songContent';
import { SongSync, type SyncOptions } from '../src/songSync';
import type { SyncRecord, SyncStore } from '../src/syncStore';
import type { Browser } from './browser';

export const mp3 = (seed: number): CueAudio => ({
  mimeType: 'audio/mpeg',
  base64: Buffer.from([0xff, 0xf3, 0x44, seed]).toString('base64'),
});

/** One browser profile: its network, its storage and the song open in Studio. */
export class Device {
  readonly audio = new Map<string, CueAudio>();
  readonly records = new Map<string, SyncRecord>();
  /** Every body this device sent to the project service. */
  readonly sent: string[] = [];
  private readonly lost = new Set<string>();
  network: 'online' | 'offline' | 'response-lost' | 'venue-login' | 'down' | 'withdrawn' = 'online';
  /** Runs once, just before this device requests a matching address. */
  meanwhile?: { path: RegExp; work: () => unknown };
  song: Loaded = { project: createDefaultProject(), audio: {} };
  sync?: SongSync;

  constructor(readonly browser: Browser) {}

  get options(): SyncOptions {
    const { account } = this.browser;
    const own = (record: SyncRecord) => `${record.account}:${record.localId}`;
    const store: SyncStore = {
      get: async (user, localId) => structuredClone(this.records.get(`${user}:${localId}`)),
      list: async (user) =>
        structuredClone([...this.records.values()].filter((record) => record.account === user)),
      put: async (record) => void this.records.set(own(record), structuredClone(record)),
      remove: async (record) => void this.records.delete(own(record)),
      audio: async (key) => this.audio.get(key),
    };
    return { account, api: cloudApi(account, this.fetch), store };
  }

  private fetch = async (path: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const { meanwhile } = this;
    if (meanwhile?.path.test(String(path))) {
      this.meanwhile = undefined;
      await meanwhile.work();
    }
    if (this.network === 'offline') throw new TypeError('Failed to fetch');
    if (this.network === 'venue-login') return new Response('<title>Wi-Fi</title>');
    if (this.network === 'down') return new Response('{}', { status: 503 });
    if (this.network === 'withdrawn') return new Response('{}', { status: 404 });
    if (init?.body) this.sent.push(String(init.body));
    const response = await this.browser.fetch(path, init);
    // The server did its work, but the device never hears about it.
    if (this.network === 'response-lost' && init?.body && response.ok) {
      const seen = this.lost.has(String(init.body));
      this.lost.add(String(init.body));
      if (!seen) throw new TypeError('Failed to fetch');
    }
    return response;
  };

  /** Opens a link on this device, signed in or not. */
  shared(code: string) {
    return sharedApi(code, this.fetch);
  }

  /** What Studio does with a song: load it, keep its audio and continue syncing. */
  async load(song: Loaded | undefined) {
    assert.ok(song, 'Expected a song to load.');
    this.song = structuredClone(song);
    for (const [key, item] of Object.entries(song.audio)) this.audio.set(key, item);
    this.sync = await SongSync.resume(this.options, this.song);
  }

  async enable() {
    this.sync = await SongSync.enable(this.options, this.song);
    return this.sync.run();
  }

  async edit(change: Partial<Song>) {
    const { project } = this.song;
    this.song = { ...this.song, project: { ...project, song: { ...project.song, ...change } } };
    await this.sync?.edited(this.song);
  }

  async speak(text: string, seed: number, key = `voice-${text}`) {
    const { sections, cues } = this.song.project.song;
    this.audio.set(key, mp3(seed));
    this.song.audio = { ...this.song.audio, [key]: mp3(seed) };
    const others = cues.filter((cue) => cue.audioKey !== key);
    await this.edit({ cues: [...others, { ...defaultCue(sections[0].id), text, audioKey: key }] });
  }

  get title() {
    return this.song.project.song.title;
  }

  async openFromCloud(title: string) {
    const songs = await this.options.api.list();
    const found = songs.find((song) => song.title === title);
    assert.ok(found, `${title} is not in the cloud.`);
    await this.load(await SongSync.open(this.options, found));
  }
}

/** A laptop that syncs a song with one spoken cue, and a tablet that opened it. */
export async function twoDevices(browser: () => Browser) {
  const [laptop, tablet] = [new Device(browser()), new Device(browser())];
  await laptop.browser.signIn('ani');
  await tablet.browser.signIn('ani');
  await laptop.edit({ title: 'Opening' });
  await laptop.speak('Reff', 1);
  assert.equal(await laptop.enable(), 'synced');
  await tablet.openFromCloud('Opening');
  assert.equal(await tablet.sync!.run(), 'synced');
  return { laptop, tablet };
}
