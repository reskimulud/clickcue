import { newId } from '../../web/src/lib/types';
import { SyncError, type Attempt, type CloudApi, type Failure } from './cloudApi';
import { describe, hashOf, restore, withDigest, type Loaded } from './songContent';
import { SONG_SCHEMA, songDigest, toCloudSong } from './songPayload';
import { settled, stored, unlinked, unsent, type SyncRecord, type SyncStore } from './syncStore';

export type SyncStatus = 'synced' | 'update' | 'conflict' | Failure;
export type SyncOptions = { account: string; api: CloudApi; store: SyncStore };

/**
 * Keeps the open song in step with its cloud copy. It never changes the song in
 * Studio. A method that returns a song also ends this instance: load the song,
 * then call `resume`. A late autosave can then not overwrite the new version.
 */
export class SongSync {
  status: SyncStatus = 'waiting';
  private ended = false;
  private queue: Promise<unknown> = Promise.resolve();
  private edits: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly options: SyncOptions,
    readonly record: SyncRecord,
  ) {}

  /** The musician's choice to sync this song. Nothing else sends a song. */
  static async enable(options: SyncOptions, open: Loaded) {
    const known = await SongSync.resume(options, open);
    if (known && !known.record.removed) return known;
    const id = { account: options.account, localId: open.project.id, project: '' };
    const sync = new SongSync(options, { ...id, ...unlinked, ...(await describe(open)) });
    await sync.save();
    return sync;
  }

  /** Continues for the song that Studio just loaded, if this account syncs it. */
  static async resume(options: SyncOptions, open: Loaded) {
    const record = await options.store.get(options.account, open.project.id);
    if (!record) return;
    const sync = new SongSync(options, record);
    const content = await describe(open);
    // Another tab or an older Studio changed the song, so its origin is unknown.
    // Without a base the server reports a conflict instead of accepting it.
    if (content.digest !== record.digest) await sync.save({ ...content, ...unlinked });
    return sync;
  }

  /** Opens a song from the account's cloud list. A local copy comes first. */
  static async open(options: SyncOptions, cloud: { id: string; localId: string }) {
    const known = await options.store.get(options.account, cloud.localId);
    if (known && !known.removed) return restore(options, known, known.local);
    const { head } = await options.api.project(cloud.id);
    const id = { account: options.account, localId: cloud.localId, project: cloud.id };
    const empty = { local: toCloudSong({}, {}), digest: '' };
    return (await new SongSync(options, { ...id, ...unlinked, ...empty }).adopt(head))!;
  }

  /** Sends songs that were closed before their last changes arrived. */
  static async sendWaiting(options: SyncOptions, openLocalId: string) {
    for (const record of await options.store.list(options.account))
      if (record.localId !== openLocalId && !record.theirs && unsent(record))
        await new SongSync(options, record).run();
  }

  /** Call with every autosave, and before `update` or `resolve`. */
  edited(open: Loaded): Promise<void> {
    const saved = this.edits.then(async () => {
      if (this.ended || open.project.id !== this.record.localId) return;
      const content = await describe(open);
      if (!this.ended) await this.save(content);
    });
    this.edits = saved.catch(() => undefined);
    return saved;
  }

  /** Sends local changes, or looks for changes from another device. */
  run(): Promise<SyncStatus> {
    return this.exclusive(async () => {
      if (this.ended) return this.status;
      try {
        this.status = await this.step();
      } catch (error) {
        if (!(error instanceof SyncError)) throw error;
        if (error.reason === 'removed') await this.save({ removed: true });
        this.status = error.reason;
      }
      return this.status;
    });
  }

  /** Returns the newer version, or nothing when local changes came first. */
  update(): Promise<Loaded | undefined> {
    return this.exclusive(async () => {
      const { head } = await this.options.api.project(this.record.project);
      return unsent(this.record) ? undefined : this.adopt(head);
    });
  }

  /**
   * Settles a conflict. The version that is not chosen stays recoverable in the
   * cloud. `both` continues with the local version as a separate song.
   */
  resolve(choice: 'mine' | 'theirs' | 'both'): Promise<Loaded | undefined> {
    return this.exclusive(async () => {
      const { record, options } = this;
      if (!record.theirs) throw new Error('There is no conflict to resolve.');
      if (choice === 'mine') {
        const attempt = this.attempt({ parent: record.theirs, resolved: true });
        await this.save({ base: record.theirs, ...settled, attempt });
        return;
      }
      let mine: Loaded, song: Loaded | undefined;
      do {
        // The server kept the version that met the conflict. Send later edits too.
        while (!stored(record)) await this.push();
        mine = await restore(options, record, record.local);
        song = await this.adopt(record.theirs ?? record.base);
      } while (!song);
      if (choice === 'theirs') return song;
      mine.project.id = newId();
      mine.project.song.title = `${mine.project.song.title.slice(0, 116)} (2)`;
      await SongSync.enable(options, mine);
      return mine;
    });
  }

  /** Stops syncing on this device. The cloud copy and the local song both stay. */
  stop(): Promise<void> {
    return this.exclusive(async () => {
      this.ended = true;
      await this.options.store.remove(this.record);
    });
  }

  /** Deletes the cloud copy and its history. The song stays on every device. */
  removeFromCloud(): Promise<void> {
    return this.exclusive(async () => {
      const { api, store } = this.options;
      if (this.record.project)
        await api.remove(this.record.project).catch((error: SyncError) => {
          if (error.reason !== 'removed') throw error;
        });
      this.ended = true;
      await store.remove(this.record);
    });
  }

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private save(changes: Partial<SyncRecord> = {}) {
    return this.options.store.put(Object.assign(this.record, changes));
  }

  private async step(): Promise<SyncStatus> {
    const { options, record } = this;
    if (record.removed) return 'removed';
    if (!record.project)
      await this.save({ project: (await options.api.create(record.localId)).id });
    let head: string;
    if (unsent(record) && !record.theirs) head = await this.push();
    else {
      const project = await options.api.project(record.project);
      if (project.schema > SONG_SCHEMA) throw new SyncError('outdated');
      ({ head } = project);
    }
    if (record.theirs) {
      await this.save({ theirs: head });
      return 'conflict';
    }
    if (head !== record.base) return 'update';
    return unsent(record) ? 'waiting' : 'synced';
  }

  private attempt(changes: Partial<Attempt> = {}) {
    const { base, digest, local } = this.record;
    return { id: newId(), parent: base, schema: SONG_SCHEMA, digest, ...local, ...changes };
  }

  /** Sends one version and returns the version that is current afterwards. */
  private async push(tries = 0): Promise<string> {
    const { options, record } = this;
    const attempt = record.attempt ?? this.attempt();
    // Remember it first. After a crash the same version goes out again.
    await this.save({ attempt });
    const { digest, ...revision } = attempt;
    try {
      const { head } = await options.api.save(record.project, revision);
      await this.save({ base: attempt.id, sent: digest, attempt: undefined });
      return head;
    } catch (error) {
      if (!(error instanceof SyncError)) throw error;
      const { missing, head } = error.details;
      if (error.code === 'MISSING_CLIPS' && tries < 3) {
        await this.upload(attempt, missing!);
        return this.push(tries + 1);
      }
      if (error.code !== 'VERSION_CONFLICT') throw error;
      const theirs = await this.revision(head!);
      // Both devices may have made the same change.
      if ((await songDigest(theirs.content)) === record.digest)
        await this.save({ base: head, sent: record.digest, ...settled });
      else await this.save({ theirs: head, aside: digest, attempt: undefined });
      return head!;
    }
  }

  private async upload(attempt: Attempt, missing: string[]) {
    const { api, store } = this.options;
    const gone = new Set<string>();
    for (const [key, hash] of Object.entries(attempt.clips)) {
      if (!missing.includes(hash)) continue;
      const audio = await store.audio(key);
      if (audio && (await hashOf(audio)) === hash)
        await api.saveClip(this.record.project, audio.base64);
      else gone.add(key);
    }
    if (!gone.size) return;
    // A recording changed or left the cache. Send its cue without audio.
    const { local } = this.record;
    const left = Object.entries(local.clips).filter(([key]) => !gone.has(key));
    const silent = await withDigest(toCloudSong(local.song, Object.fromEntries(left)));
    // An edit may have arrived meanwhile. The next try then drops the recording from it.
    if (this.record.local === local) await this.save(silent);
    const { parent, resolved } = attempt;
    await this.save({ attempt: this.attempt({ parent, resolved }) });
  }

  private async revision(id: string) {
    const revision = await this.options.api.revision(this.record.project, id);
    if (revision.schema > SONG_SCHEMA) throw new SyncError('outdated');
    return revision;
  }

  /** Makes a cloud version the local one, unless an edit came first while it arrived. */
  private async adopt(id: string): Promise<Loaded | undefined> {
    const { content, createdAt } = await this.revision(id);
    const song = await restore(this.options, this.record, content, createdAt);
    const version = await withDigest(toCloudSong(content.song, content.clips));
    // `edited` replaces this promise at once, so an unfinished edit counts too.
    for (let last; last !== this.edits; await last) last = this.edits;
    if (!stored(this.record)) return;
    this.ended = true;
    await this.save({ ...version, base: id, sent: version.digest, ...settled });
    return song;
  }
}
