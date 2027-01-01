import { SyncError, type CloudApi, type Failure } from './cloudApi';
import { clipHash, describeSong, songDigest, SONG_SCHEMA, toCloudSong } from './songPayload';
import { LinkChanged, type SyncRecord, type SyncStore } from './syncStore';
import { newId, type CueAudio, type Project } from './types';

export type Loaded = { project: Project; audio: Record<string, CueAudio> };
export type SyncStatus =
  | 'changed'
  | 'setupFailed'
  | 'off'
  | 'synced'
  | 'update'
  | 'conflict'
  | 'quota'
  | 'storage'
  | Failure;

export async function describe({ project, audio }: Loaded) {
  const local = await describeSong(project.song, audio);
  return { local, digest: await songDigest(local) };
}

export function failure(error: unknown): SyncStatus {
  if (error instanceof LinkChanged) return 'changed';
  if (!(error instanceof SyncError)) return 'storage';
  if (error.code === 'STORAGE_QUOTA_EXCEEDED') return 'quota';
  return error.reason;
}

// One writer per link. Network waits never block the local autosave queue.
export class SongSync {
  private writes = Promise.resolve();
  private stopped = false;
  mismatch = false;

  constructor(
    private readonly store: SyncStore,
    private readonly api: CloudApi,
    public record: SyncRecord,
  ) {}

  get pending() {
    const r = this.record;
    return !r.removed && (!!r.attempt || (!r.conflict && r.digest !== r.sent));
  }

  private change(patch: Partial<SyncRecord> | (() => Promise<Partial<SyncRecord>>)) {
    const write = this.writes.then(async () => {
      if (this.stopped) return;
      const update = typeof patch === 'function' ? await patch() : patch;
      this.record = await this.store.change(this.record, update);
    });
    this.writes = write.catch(() => undefined);
    return write;
  }

  async edited(open: Loaded) {
    const update = await describe(open);
    if (update.digest !== this.record.digest) {
      try {
        await this.change(this.mismatch ? { ...update, unknownBase: true } : update);
      } catch (error) {
        if (!(error instanceof LinkChanged)) throw error;
        // A second tab already committed its version. Preserve that head and
        // submit this tab's edit as an alternate, never as its successor.
        const rows = await this.store.list(this.record.account);
        const latest = rows.find((r) => r.link === this.record.link);
        if (
          !latest ||
          latest.removed ||
          latest.conflict ||
          latest.attempt ||
          latest.digest !== latest.sent
        )
          throw error;
        this.record = latest;
        await this.change({ ...update, unknownBase: true });
      }
    }
    this.mismatch = false;
  }

  async stop(deleteCloud: boolean) {
    await this.writes;
    if (deleteCloud && this.record.project) {
      try {
        await this.api.remove(this.record.project);
      } catch (error) {
        if (!(error instanceof SyncError && error.reason === 'removed')) throw error;
      }
    }
    await this.store.remove(this.record);
    this.stopped = true;
  }

  async run(): Promise<SyncStatus> {
    try {
      if (this.record.removed) return 'removed';
      if (this.record.conflict && !this.record.attempt) {
        const { schema } = await this.api.project(this.record.project);
        return schema > SONG_SCHEMA ? 'outdated' : 'conflict';
      }
      if (!this.record.project) {
        const { id } = await this.api.create(this.record.localId);
        if (!id) return 'waiting';
        await this.change({ project: id });
      }
      if (this.pending) return await this.push();
      const { schema, head } = await this.api.project(this.record.project);
      if (schema > SONG_SCHEMA) return 'outdated';
      if (this.pending) return 'waiting';
      return head === this.record.base ? 'synced' : 'update';
    } catch (error) {
      if (error instanceof SyncError && error.reason === 'removed')
        await this.change({ removed: true });
      const status = failure(error);
      return this.record.conflict && !this.pending && status === 'waiting' ? 'conflict' : status;
    }
  }

  // Resolutions are ordinary durable attempts. If the head moves again,
  // the server records another conflict instead of accepting a stale choice.
  async resolve(head: string, mine: boolean) {
    const { local, digest, archived, attempt } = this.record;
    if (!mine && archived === digest && !attempt) return;
    if (attempt) throw new LinkChanged();
    await this.change({
      conflict: head,
      unknownBase: false,
      attempt: {
        ...local,
        digest,
        id: newId(),
        schema: SONG_SCHEMA,
        parent: mine ? head : '',
        resolved: mine,
      },
    });
    const result = await this.push();
    if (mine && result === 'synced') return;
    if (!mine && (this.record.archived === digest || this.record.sent === digest)) return;
    throw new LinkChanged();
  }

  private acknowledge(base: string, sent: string) {
    return this.change({
      base,
      sent,
      attempt: undefined,
      conflict: undefined,
      archived: undefined,
    });
  }

  private async push(): Promise<SyncStatus> {
    const { base, local, digest, project } = this.record;
    const attempt = this.record.attempt ?? {
      ...local,
      digest,
      id: newId(),
      parent: this.record.unknownBase ? '' : base,
      schema: SONG_SCHEMA,
    };
    // Persist the exact request before sending. A retry after a crash or lost
    // response must use the same UUID, even if the musician has edited since.
    if (!this.record.attempt) await this.change({ attempt, unknownBase: false });
    for (let tries = 0; ; tries++) {
      try {
        const { head } = await this.api.save(project, attempt);
        await this.acknowledge(attempt.id, attempt.digest);
        if (this.pending) return 'waiting';
        return head === attempt.id ? 'synced' : 'update';
      } catch (error) {
        if (!(error instanceof SyncError)) throw error;
        const { head, missing } = error.details;
        if (error.code === 'MISSING_CLIPS' && missing?.length && tries < 2) {
          if (!(await this.upload(attempt.clips, new Set(missing)))) return 'waiting';
          continue;
        }
        if (error.code === 'VERSION_CONFLICT' && head) {
          const remote = await this.api.revision(project, head);
          // Compare the submitted version only. Edits made during the download
          // are still pending, and no downloaded version enters Studio.
          if ((await songDigest(remote.content)) === attempt.digest) {
            await this.acknowledge(head, attempt.digest);
            return this.pending ? 'waiting' : 'synced';
          }
          await this.change({ conflict: head, archived: attempt.digest, attempt: undefined });
          return 'conflict';
        }
        // A definitive rejection permits a corrected edit with a fresh UUID.
        if (error.reason === 'rejected') await this.change({ attempt: undefined });
        throw error;
      }
    }
  }

  private async upload(clips: Record<string, string>, missing: Set<string>) {
    const gone = new Set<string>();
    for (const [key, hash] of Object.entries(clips)) {
      if (!missing.has(hash)) continue;
      const audio = await this.store.audio(key);
      if (!audio || (await clipHash(audio.base64)) !== hash) {
        gone.add(key);
        continue;
      }
      await this.api.saveClip(this.record.project, audio.base64);
      missing.delete(hash);
    }
    if (!gone.size) return true;
    // Rebuild from the latest queue entry inside the write lock. A cache
    // eviction must not discard a cue, a replacement recording or newer edits.
    await this.change(async () => {
      const { song, clips: latest } = this.record.local;
      const cues = song.cues.map((cue) => {
        if (!('audioKey' in cue)) return cue;
        const { audioKey, ...silent } = cue;
        return audioKey && gone.has(audioKey) && latest[audioKey] === clips[audioKey]
          ? silent
          : cue;
      });
      const local = toCloudSong({ ...song, cues }, latest);
      return { attempt: undefined, local, digest: await songDigest(local) };
    });
    return false;
  }
}
