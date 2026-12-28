import type { AssistantApi, WaitingDraft } from './assistantApi';
import { applyDraft, attachSpeech, DraftError } from './draft';
import { describe, type Loaded } from './songContent';
import { SongSync, type SyncOptions, type SyncStatus } from './songSync';

/** The song on this device, as Studio saves it. */
export type Device = {
  options: SyncOptions;
  saved: () => Promise<Loaded | undefined>;
  save: (song: Loaded) => Promise<void>;
};

/**
 * `ready` carries the song as it would become. `update` waits until this device
 * has loaded the newer version. An `outdated` draft can only be removed.
 */
export type Review = {
  draft: WaitingDraft;
  status: 'ready' | 'update' | 'outdated';
  after?: Loaded;
};

const MP3 = { mimeType: 'audio/mpeg' };

/** The song with a draft in it, and the speech that was generated for the draft. */
async function withDraft(
  { project, audio }: Loaded,
  { changes }: WaitingDraft,
  speech: string[],
  record: (key: string) => Promise<{ base64: string }>,
): Promise<Loaded> {
  const known = new Set([...speech, ...Object.keys(audio)]);
  const untouched = new Set(project.song.cues.map((cue) => JSON.stringify(cue)));
  const song = await attachSpeech(
    applyDraft(project.song, changes),
    (key, cue) => known.has(key) && !untouched.has(JSON.stringify(cue)),
  );
  const keys = song.cues.flatMap(({ audioKey }) => audioKey ?? []);
  const fresh = [...new Set(keys)].filter((key) => !audio[key] && speech.includes(key));
  const added = await Promise.all(
    fresh.map(async (key) => [key, { ...MP3, base64: (await record(key)).base64 }] as const),
  );
  const types = Object.fromEntries(fresh.map((key) => [key, MP3]));
  return {
    project: { ...project, song, audio: { ...project.audio, ...types } },
    audio: { ...audio, ...Object.fromEntries(added) },
  };
}

/** Compares each draft with the open song. This only reads, here and in the cloud. */
export async function reviewDrafts({ options, saved }: Device, api: AssistantApi) {
  const before = await saved();
  const record = before && (await options.store.get(options.account, before.project.id));
  if (!before || !record?.project) return;
  const cloud = record.project;
  const [drafts, speech, { head }, { digest }] = await Promise.all([
    api.drafts(cloud),
    api.speech(cloud),
    options.api.project(cloud),
    describe(before),
  ]);
  const edited = digest !== record.sent || Boolean(record.attempt ?? record.theirs);

  const review = async (draft: WaitingDraft): Promise<Review> => {
    if (draft.version !== head || edited) return { draft, status: 'outdated' };
    if (record.base !== head) return { draft, status: 'update' };
    try {
      const record = (key: string) => api.recording(cloud, key);
      return { draft, status: 'ready', after: await withDraft(before, draft, speech, record) };
    } catch (error) {
      if (!(error instanceof DraftError)) throw error;
      return { draft, status: 'outdated' };
    }
  };
  return { project: cloud, before, reviews: await Promise.all(drafts.map(review)) };
}

/**
 * Puts `next` in place of the song that was on screen, as one new version. This
 * accepts a draft, and undoes it again. Without a connection it is sent later.
 */
export async function replaceSong(
  { options, saved, save }: Device,
  shown: Loaded,
  next: Loaded,
): Promise<SyncStatus | 'changed'> {
  // Studio can be open in another tab.
  const open = await saved();
  if (open?.project.id !== shown.project.id) return 'changed';
  if ((await describe(open)).digest !== (await describe(shown)).digest) return 'changed';
  const sync = await SongSync.resume(options, open);
  if (!sync) return 'changed';
  const song = { ...next, project: { ...next.project, updatedAt: new Date().toISOString() } };
  await save(song);
  await sync.edited(song);
  return sync.run();
}
