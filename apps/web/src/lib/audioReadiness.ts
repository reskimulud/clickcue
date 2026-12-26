import type { AudioCache } from './audioDecode';
import { decodeLimit, runLimited } from './decodeQueue';
import type { CueAudio, Song } from './types';

export function inventory(
  song: Song,
  audio: Record<string, CueAudio>,
  files: Record<string, Blob>,
) {
  const cues = song.cues.filter((cue) => cue.text.trim() || cue.audioKey);
  return {
    cues,
    missingCues: cues.filter((cue) => !cue.audioKey || !audio[cue.audioKey]),
    disconnected: song.references.filter((track) => !files[track.sha256]),
  };
}

export interface DecodeReport {
  checked: number;
  brokenCues: string[];
  brokenFiles: string[];
}

// Check the entire show. Missing inputs belong to inventory. A bad clip
// should not hide another track's error or start any sources.
export async function checkDecoding(
  ctx: AudioContext,
  signal: AbortSignal,
  cache: AudioCache,
  song: Song,
  audio: Record<string, CueAudio>,
  files: Record<string, Blob>,
) {
  const clips = new Map<CueAudio, string[]>();
  for (const cue of song.cues) {
    const item = cue.audioKey && audio[cue.audioKey];
    if (!item) continue;
    const ids = clips.get(item) ?? [];
    ids.push(cue.id);
    clips.set(item, ids);
  }
  const report: DecodeReport = { checked: 0, brokenCues: [], brokenFiles: [] };
  const tasks: Array<() => Promise<void>> = [];
  for (const [item, ids] of clips)
    tasks.push(async () => {
      try {
        await cache.decodeCue(ctx, signal, item);
      } catch {
        if (!signal.aborted) report.brokenCues.push(...ids);
      }
    });
  for (const track of song.references) {
    const file = files[track.sha256];
    if (file)
      tasks.push(async () => {
        try {
          await cache.decodeFile(ctx, signal, file);
        } catch {
          if (!signal.aborted) report.brokenFiles.push(track.sha256);
        }
      });
  }
  await runLimited(tasks, decodeLimit(files), signal, async (task) => {
    await task();
    if (!signal.aborted) report.checked++;
  });
  return report;
}
