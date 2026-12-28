import { SyncError, type CloudApi, type Failure } from './cloudApi';
import { clipHash, describeSong, songDigest, SONG_SCHEMA, toCloudSong } from './songPayload';
import type { SyncRecord, SyncStore } from './syncStore';
import { newId, type CueAudio, type Project } from './types';

export type Loaded = { project: Project; audio: Record<string, CueAudio> };
export type SyncStatus =
  'setupFailed' | 'off' | 'synced' | 'update' | 'conflict' | 'quota' | 'storage' | Failure;

export async function describe({ project, audio }: Loaded) {
  const local = await describeSong(project.song, audio);
  return { local, digest: await songDigest(local) };
}

export function failure(error: unknown): SyncStatus {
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
    return !r.removed && !r.conflict && (!!r.attempt || r.digest !== r.sent);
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
    if (update.digest !== this.record.digest)
      await this.change(this.mismatch ? { ...update, unknownBase: true } : update);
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
      if (this.record.conflict) return 'conflict';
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
      return failure(error);
    }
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
        await this.change({ base: attempt.id, sent: attempt.digest, attempt: undefined });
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
            await this.change({ base: head, sent: attempt.digest, attempt: undefined });
            return this.pending ? 'waiting' : 'synced';
          }
          await this.change({ conflict: head, attempt: undefined });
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
