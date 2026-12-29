import { cueCacheKey, cueSignature } from './tts';
import type { Cue, Project } from './types';

// Render results live outside the undo stack. Only the same cue with the same
// synthesis inputs can recover a result, even after edits or a delayed response.
export function renderIdentity(cue: Cue) {
  return JSON.stringify([cue.id, cueSignature(cue)]);
}

export function withRenders(project: Project, renders: ReadonlyMap<string, string>): Project {
  if (!renders.size) return project;
  const cues = project.song.cues.map((cue) => {
    const key = renders.get(renderIdentity(cue));
    return key && key !== cue.audioKey ? { ...cue, audioKey: key } : cue;
  });
  if (cues.every((cue, i) => cue === project.song.cues[i])) return project;
  return { ...project, song: { ...project.song, cues } };
}

// Check content-addressed keys once before admitting a saved song to history.
// Older opaque clip identifiers still belong to their original cue snapshot.
export async function validateCueKeys(project: Project): Promise<Project> {
  const cues: Cue[] = [];
  const hashes = new Map<string, string>();
  for (const cue of project.song.cues) {
    if (!cue.audioKey || !/^[a-f0-9]{64}$/i.test(cue.audioKey)) {
      cues.push(cue);
      continue;
    }
    const signature = cueSignature(cue);
    const expected = hashes.get(signature) ?? (await cueCacheKey(cue).catch(() => ''));
    hashes.set(signature, expected);
    if (expected === cue.audioKey) cues.push(cue);
    else {
      const { audioKey: _stale, ...pending } = cue;
      cues.push(pending);
    }
  }
  return { ...project, song: { ...project.song, cues } };
}
