import { SyncError, type CloudApi, type CloudProject, type History } from './cloudApi';
import { restoreSong } from './restoreSong';
import { songDigest, SONG_SCHEMA, type CloudSong } from './songPayload';
import { describe, failure, SongSync, type Loaded, type SyncStatus } from './songSync';
import { LinkChanged, type SyncRecord, type SyncStore } from './syncStore';
import { newId } from './types';

export type Selection = {
  project: CloudProject;
  choice: 'open' | 'update' | 'mine' | 'theirs' | 'both' | 'history';
  revision?: History['revisions'][number];
};

function supported(project: CloudProject) {
  if (project.schema !== SONG_SCHEMA) throw new SyncError('outdated');
}

export class CloudLibrary {
  readonly links = new Map<string, SongSync>();

  constructor(
    private readonly account: string,
    private readonly api: CloudApi,
    private readonly store: SyncStore,
  ) {}

  private attach(record: SyncRecord) {
    this.links.set(record.localId, new SongSync(this.store, this.api, record));
  }

  async start() {
    for (const record of await this.store.list(this.account)) this.attach(record);
  }

  list() {
    return this.api.list();
  }

  async history(id: string) {
    const project = await this.api.project(id);
    supported(project);
    return project;
  }

  // Older Studio builds or a different account may have saved a different
  // local version. Never silently replace an owner's queued snapshot on login.
  async compare(open: Loaded) {
    const song = this.links.get(open.project.id);
    if (song) song.mismatch = (await describe(open)).digest !== song.record.digest;
  }

  async preview(open: Loaded, valid: () => boolean) {
    const song = this.links.get(open.project.id);
    if (!song) throw new LinkChanged();
    const status = song.mismatch ? 'conflict' : await song.run();
    if (!valid()) throw new LinkChanged();
    const { project, base, sent } = song.record;
    const revoke = (id: string) => this.api.revoke(project, id);
    const shares = project && status !== 'removed' ? await this.api.shares(project) : [];
    if (status !== 'synced' && status !== 'update') return { status, shares, revoke };
    const { content } = await this.api.revision(project, base);
    if ((await songDigest(content)) !== sent || (await describe(open)).digest !== sent || !valid())
      throw new LinkChanged();
    const create = (days: number) => {
      if (
        !valid() ||
        this.links.get(open.project.id) !== song ||
        song.record.conflict ||
        song.record.base !== base
      )
        throw new LinkChanged();
      return this.api.share(project, base, days);
    };
    return { status, shares, revoke, content, create };
  }

  private async record(open: Loaded): Promise<SyncRecord> {
    return {
      account: this.account,
      localId: open.project.id,
      project: '',
      link: newId(),
      base: '',
      sent: '',
      ...(await describe(open)),
    };
  }

  async enable(open: Loaded, valid: () => boolean) {
    const record = await this.record(open);
    if (!valid()) return;
    await this.store.add(record);
    this.attach(record);
    if (valid()) await this.store.remember(this.account);
  }

  async stop(song: SongSync, remove: boolean) {
    await song.stop(remove);
    this.links.delete(song.record.localId);
    if (!this.links.size) await this.store.remember('');
  }

  async send(
    current: SongSync | undefined,
    present: (s: SyncStatus) => void,
    active: () => boolean,
  ) {
    const records = [...this.links.values()].filter((song) => song !== current && song.pending);
    if (current) records.unshift(current);
    let retry = false;
    for (const song of records) {
      if (!active()) break;
      const status = await song.run().catch(failure);
      if (status === 'waiting') retry = true;
      if (song === current && active())
        present(song.mismatch && status === 'synced' ? 'conflict' : status);
      if (status === 'signed-out') break;
    }
    return retry;
  }

  private restore(project: CloudProject, content: CloudSong, time: string, signal: AbortSignal) {
    return restoreSong(
      project.localId,
      this.store.audio,
      (hash) => this.api.clip(project.id, hash),
      content,
      time,
      signal,
    );
  }

  private async checkHead(project: CloudProject) {
    supported(project);
    const now = await this.history(project.id);
    if (now.head !== project.head || now.localId !== project.localId) throw new LinkChanged();
  }

  private async adopt(
    project: CloudProject,
    open: Loaded,
    both: boolean,
    signal: AbortSignal,
    valid: () => boolean,
  ) {
    const check = () => {
      if (!valid() || signal.aborted) throw new LinkChanged();
    };
    const previous = this.links.get(project.localId)?.record;
    const version = await this.api.revision(project.id, project.head);
    const remote = await this.restore(project, version.content, version.createdAt, signal);
    const next = await this.record(remote);
    next.project = project.id;
    next.base = project.head;
    next.sent = next.digest;
    if (previous) next.link = previous.link;
    const copy = both
      ? {
          project: {
            ...open.project,
            id: newId(),
            song: { ...open.project.song, title: open.project.song.title.slice(0, 116) + ' (2)' },
          },
          audio: open.audio,
        }
      : undefined;
    const extra = copy && (await this.record(copy));
    check();
    await this.checkHead(project);
    check();
    await this.store.adopt(previous, next, valid, extra);
    this.attach(next);
    if (extra) this.attach(extra);
    return copy ?? remote;
  }

  // The timestamps and heads shown at confirmation belong to one snapshot.
  // Never silently accept another version after a slow clip download.
  async recover(selection: Selection, open: Loaded, signal: AbortSignal, valid: () => boolean) {
    const { project, choice, revision } = selection;
    const link = this.links.get(project.localId);
    const check = () => {
      if (!valid() || signal.aborted) throw new LinkChanged();
    };
    await this.checkHead(project);
    check();
    if (choice === 'history') {
      if (!revision) throw new LinkChanged();
      const version = await this.api.revision(project.id, revision.id);
      const copy = await this.restore(project, version.content, version.createdAt, signal);
      await this.checkHead(project);
      check();
      copy.project.id = newId();
      return copy;
    }

    if (choice !== 'open') {
      if (
        !link ||
        link.record.project !== project.id ||
        project.localId !== open.project.id ||
        link.pending ||
        link.record.removed
      )
        throw new LinkChanged();
      if (choice === 'update') {
        if (link.record.conflict || link.mismatch) throw new LinkChanged();
      } else {
        if (!link.record.conflict && !link.mismatch) throw new LinkChanged();
        if (link.mismatch) await link.edited(open);
        check();
        await link.resolve(project.head, choice === 'mine');
        check();
        if (choice === 'mine') return;
      }
    } else if (link && !link.record.removed) {
      if (link.record.project !== project.id || open.project.id === project.localId)
        throw new LinkChanged();
      // Opening a closed song must never throw away its queued offline work.
      if (link.pending || link.record.conflict) {
        const queued = await this.restore(project, link.record.local, project.updatedAt, signal);
        check();
        return queued;
      }
    }
    return this.adopt(project, open, choice === 'both', signal, valid);
  }
}
