import { decodeLimit } from './decodeQueue';
import { decodeReferencePeaks } from './reference';

type Peaks = Awaited<ReturnType<typeof decodeReferencePeaks>>;
type Job = {
  file: File;
  state: 'queued' | 'running' | 'done';
  result?: Peaks;
  controller: AbortController;
};
export type Waveforms = { waveforms: Record<string, Peaks>; waveformBusy: Record<string, boolean> };

// One queue per Studio. Keep only peaks for connected files. Obsolete browser
// decodes still count against the limit until their promises settle.
export class WaveformQueue {
  private readonly jobs = new Map<string, Job>();
  private active = 0;
  private limit = 4;

  constructor(private readonly update: (snapshot: Waveforms) => void) {}

  sync(files: Record<string, File>, starting: boolean) {
    let changed = false;
    for (const [key, job] of this.jobs) {
      if (files[key] === job.file) continue;
      job.controller.abort();
      this.jobs.delete(key);
      changed = true;
    }
    for (const [key, file] of Object.entries(files)) {
      if (this.jobs.has(key)) continue;
      this.jobs.set(key, { file, state: 'queued', controller: new AbortController() });
      changed = true;
    }
    this.limit = starting ? 0 : decodeLimit(files);
    if (changed) this.publish();
    this.pump();
  }

  clear() {
    for (const job of this.jobs.values()) job.controller.abort();
    this.jobs.clear();
  }

  private publish() {
    const snapshot: Waveforms = { waveforms: {}, waveformBusy: {} };
    for (const [key, job] of this.jobs) {
      if (job.result) snapshot.waveforms[key] = job.result;
      if (job.state !== 'done') snapshot.waveformBusy[key] = true;
    }
    this.update(snapshot);
  }

  private pump() {
    for (const job of this.jobs.values()) {
      if (this.active >= this.limit) return;
      if (job.state !== 'queued') continue;
      job.state = 'running';
      this.active++;
      void this.decode(job);
    }
  }

  private async decode(job: Job) {
    try {
      job.result = await decodeReferencePeaks(job.file, 700, job.controller.signal);
    } catch {
      // The lane shows its unavailable placeholder. Playback reports its own errors.
    } finally {
      this.active--;
      job.state = 'done';
      if (!job.controller.signal.aborted) this.publish();
      this.pump();
    }
  }
}
