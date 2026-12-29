import { cloudApi } from './cloudApi';
import { describe, failure, SongSync, type Loaded, type SyncStatus } from './songSync';
import { scheduleSync } from './syncSchedule';
import { browserStore } from './syncStore';
import { newId } from './types';

// Keep one open snapshot and a durable queue for every opted-in song. Only
// confirmed sessions may send. An outage can still journal local changes.
export class StudioSync {
  private owner = '';
  private current?: Loaded;
  private saved?: Loaded;
  private stopping?: SongSync;
  private links = new Map<string, SongSync>();
  private writes = Promise.resolve();
  private schedule?: ReturnType<typeof scheduleSync>;
  private controller?: AbortController;
  private running?: Promise<boolean>;
  private epoch = 0;
  private version = 0;
  private api?: ReturnType<typeof cloudApi>;

  constructor(private readonly show: (status: SyncStatus) => void) {}

  private get link() {
    return this.current && this.links.get(this.current.project.id);
  }

  private queue(work: () => Promise<void>) {
    const epoch = this.epoch;
    const write = this.writes.then(() => {
      if (this.epoch === epoch) return work();
    });
    this.writes = write.catch(() => {
      if (epoch === this.epoch) this.show('storage');
    });
    return write;
  }

  // A project switch can cancel the 400 ms local save. Capture the previous
  // song before replacing it, even when its fingerprint is still pending.
  load(open: Loaded) {
    void this.flush();
    this.current = this.saved = open;
    this.version++;
    this.resume(open);
  }

  track(open: Loaded) {
    if (this.current?.project === open.project && this.current.audio === open.audio) return;
    this.current = open;
    this.version++;
    if (this.link) {
      this.show('waiting');
      this.schedule?.edited();
    }
  }

  flush() {
    const open = this.current;
    if (this.owner && open && open !== this.saved) {
      this.saved = open;
      void this.queue(async () => {
        const song = this.links.get(open.project.id);
        if (!song || song.record.removed) return;
        try {
          await song.edited(open);
        } catch (error) {
          if (this.saved === open) this.saved = undefined;
          throw error;
        }
      });
    }
    return this.writes;
  }

  // Older Studio builds or a different account may have saved a different
  // local version. Never silently replace an owner's queued snapshot on login.
  private async compare(open: Loaded) {
    const song = this.link;
    if (song) song.mismatch = (await describe(open)).digest !== song.record.digest;
  }

  private resume(open: Loaded) {
    const version = this.version;
    void this.queue(async () => {
      const song = this.links.get(open.project.id);
      if (version !== this.version) return;
      await this.compare(open);
      if (version !== this.version) return;
      this.show(song ? 'waiting' : 'off');
      this.schedule?.now();
    });
  }

  private reset() {
    this.schedule?.stop();
    this.controller?.abort();
    this.epoch++;
    this.schedule = undefined;
    this.api = undefined;
    this.links.clear();
    this.owner = '';
    this.saved = this.current;
    this.show('off');
  }

  dispose() {
    this.reset();
  }

  async session(owner: string | null, deleted?: string) {
    if (owner && this.owner === owner && this.schedule) return;

    const before = this.epoch;
    await this.flush();
    if (before !== this.epoch) return;
    this.reset();
    if (!owner) {
      if (deleted) await browserStore.clear(deleted);
      await browserStore.remember('');
      return;
    }
    await this.start(owner, true);
  }

  // Expiry pauses sends, but edits can still wait for this account.
  // Offline reload never treats the last account as authenticated.
  async offline(expired = false) {
    if (expired && this.schedule) {
      const before = this.epoch;
      await this.flush();
      if (before !== this.epoch) return;
      this.reset();
    }
    if (this.owner) return;
    const epoch = this.epoch;
    const owner = await browserStore.last();
    if (owner && epoch === this.epoch && !this.owner) {
      await this.start(owner, false);
      await this.flush();
    }
  }

  private start(owner: string, online: boolean) {
    this.owner = owner;
    const epoch = this.epoch;
    const controller = new AbortController();
    this.controller = controller;
    const api = cloudApi(owner, (url, init) =>
      fetch(url, {
        ...init,
        signal: AbortSignal.any([controller.signal, init!.signal!]),
      }),
    );
    this.api = api;
    return this.queue(async () => {
      const records = await browserStore.list(owner);
      if (epoch !== this.epoch) return;
      for (const record of records)
        this.links.set(record.localId, new SongSync(browserStore, api, record));
      if (this.saved) await this.compare(this.saved);
      if (epoch !== this.epoch) return;
      if (online) {
        await browserStore.remember(records.length ? owner : '');
        if (epoch !== this.epoch) return;
        this.schedule = scheduleSync(() => this.run(), window, document);
      }
      this.show(this.link ? 'waiting' : 'off');
    });
  }

  private run() {
    const epoch = this.epoch;
    const work = async () => {
      await this.flush();
      if (epoch !== this.epoch) return false;
      const current = this.link;
      const version = this.version;
      let retry = false;
      const records = [...this.links.values()].filter((song) => song !== current && song.pending);
      if (current) records.unshift(current);
      for (const song of records) {
        if (epoch !== this.epoch) return false;
        if (song === this.stopping || (song === current && !this.saved)) continue;
        const status = await song.run().catch(failure);
        if (status === 'waiting') retry = true;
        if (version === this.version && this.link === song)
          this.show(song.mismatch && status === 'synced' ? 'conflict' : status);
        if (status === 'signed-out') break;
      }
      return retry;
    };
    return (this.running = work());
  }

  private async stop(song: SongSync, open: Loaded, remove: boolean) {
    const epoch = this.epoch;
    try {
      this.stopping = song;
      await this.running;
      if (epoch !== this.epoch) return;
      await song.stop(remove);
      if (epoch !== this.epoch) return;
      this.links.delete(open.project.id);
      if (!this.links.size) await browserStore.remember('');
      if (open === this.current) this.show('off');
    } finally {
      this.stopping = undefined;
    }
  }

  async action(action: 'enable' | 'retry' | 'stop' | 'delete') {
    const open = this.current;
    const epoch = this.epoch;
    if (!open || !this.owner || !this.api) return;
    try {
      await this.flush();
      if (epoch !== this.epoch || open !== this.current) return;
      const song = this.link;
      if (!song && action !== 'enable') return;
      if (action === 'enable' && !song) {
        const content = await describe(open);
        if (epoch !== this.epoch || open !== this.current || !this.api) return;
        const record = {
          account: this.owner,
          localId: open.project.id,
          project: '',
          link: newId(),
          base: '',
          sent: '',
          ...content,
        };
        await browserStore.add(record);
        if (epoch !== this.epoch) return;
        this.links.set(record.localId, new SongSync(browserStore, this.api, record));
        await browserStore.remember(this.owner);
      } else if (song && (action === 'stop' || action === 'delete')) {
        return await this.stop(song, open, action === 'delete');
      }
      if (this.saved) this.show('waiting');
      this.schedule?.now();
    } catch (error) {
      if (epoch === this.epoch)
        this.show(action === 'enable' && !this.link ? 'setupFailed' : failure(error));
    }
  }
}
