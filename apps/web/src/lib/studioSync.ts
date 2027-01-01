import { cloudApi } from './cloudApi';
import { failure, type Loaded, type SyncStatus } from './songSync';
import { scheduleStudioSync } from './draftAnswers';
import { browserStore, LinkChanged } from './syncStore';
import { CloudLibrary, type Selection } from './cloudLibrary';

// Keep one open snapshot and a durable queue for every opted-in song. Only
// confirmed sessions may send. An outage can still journal local changes.
export class StudioSync {
  private owner = '';
  private current?: Loaded;
  private saved?: Loaded;
  private busy = false;
  private library?: CloudLibrary;
  private writes = Promise.resolve();
  private schedule?: ReturnType<typeof scheduleStudioSync>;
  private controller?: AbortController;
  private running?: Promise<boolean>;
  private epoch = 0;
  private version = 0;

  constructor(private readonly show: (status: SyncStatus) => void) {}

  private get link() {
    return this.current && this.library?.links.get(this.current.project.id);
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
    const version = ++this.version;
    void this.queue(async () => {
      const song = this.library?.links.get(open.project.id);
      if (version !== this.version) return;
      await this.library?.compare(open);
      if (version !== this.version) return;
      this.show(song ? 'waiting' : 'off');
      this.schedule?.now();
    });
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
        const song = this.library?.links.get(open.project.id);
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

  private reset() {
    this.schedule?.stop();
    this.controller?.abort();
    this.epoch++;
    this.schedule = undefined;
    this.library = undefined;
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
    this.controller = new AbortController();
    const { signal } = this.controller;
    const api = cloudApi(owner, fetch, signal);
    const library = new CloudLibrary(owner, api, browserStore);
    this.library = library;
    return this.queue(async () => {
      await library.start();
      if (epoch !== this.epoch) return;
      if (this.saved) await library.compare(this.saved);
      if (epoch !== this.epoch) return;
      if (online) {
        await browserStore.remember(library.links.size ? owner : '');
        if (epoch !== this.epoch) return;
        this.schedule = scheduleStudioSync(() => this.run(), owner, signal);
      }
      this.show(this.link ? 'waiting' : 'off');
    });
  }

  private run() {
    const epoch = this.epoch;
    const active = () => this.epoch === epoch && !this.busy;
    return (this.running = this.flush().then(() => {
      if (!active() || !this.library || !this.saved) return false;
      const version = this.version;
      const present = (status: SyncStatus) => {
        if (version === this.version) this.show(status);
      };
      return this.library.send(this.link, present, active);
    }));
  }

  draftContext(owner: string) {
    const { current: open, link, version } = this;
    if (!open || !link?.record.project || owner !== this.owner || !this.schedule)
      throw new LinkChanged();
    const valid = () => this.link === link && this.version === version && !this.busy;
    return { open, link, valid };
  }

  async list() {
    return (await this.connected()).list();
  }
  async history() {
    const library = await this.connected();
    if (!this.link?.record.project) throw new LinkChanged();
    return library.history(this.link.record.project);
  }
  private async connected() {
    await this.writes;
    if (!this.schedule || !this.library) throw new LinkChanged();
    return this.library;
  }
  preview(signal: AbortSignal) {
    return this.exclusive(signal, (library, open, valid) => library.preview(open, valid));
  }

  recover(selection: Selection, signal: AbortSignal, load: (next: Loaded) => void) {
    return this.exclusive(signal, async (library, open, valid) => {
      const next = await library.recover(selection, open, signal, valid);
      if (!valid()) throw new LinkChanged();
      if (next) load(next);
    });
  }

  private async exclusive<T>(
    signal: AbortSignal,
    work: (library: CloudLibrary, open: Loaded, valid: () => boolean) => Promise<T>,
  ) {
    const { current: open, library, version } = this;
    const valid = () => !signal.aborted && this.version === version && this.library === library;
    if (this.busy || !open || !library || !this.schedule) throw new LinkChanged();
    this.busy = true;
    try {
      await this.running;
      await this.flush();
      if (!valid() || !this.saved) throw new LinkChanged();
      return await work(library, open, valid);
    } finally {
      this.busy = false;
      this.schedule?.now();
    }
  }

  async action(action: 'enable' | 'retry' | 'stop' | 'delete') {
    const open = this.current;
    const epoch = this.epoch;
    if (this.busy || !open || !this.owner || !this.library) return;
    try {
      await this.flush();
      if (epoch !== this.epoch || open !== this.current) return;
      const song = this.link;
      if (!song && action !== 'enable') return;
      if (action === 'enable' && !song) {
        const valid = () => epoch === this.epoch && this.current === open;
        await this.library.enable(open, valid);
        if (!valid()) return;
      } else if (song && (action === 'stop' || action === 'delete')) {
        this.busy = true;
        try {
          await this.running;
          if (epoch !== this.epoch) return;
          await this.library.stop(song, action === 'delete');
          if (open === this.current && epoch === this.epoch) this.show('off');
        } finally {
          this.busy = false;
        }
        return;
      }
      if (this.saved) this.show('waiting');
      this.schedule?.now();
    } catch (error) {
      if (epoch === this.epoch)
        this.show(action === 'enable' && !this.link ? 'setupFailed' : failure(error));
    }
  }
}
