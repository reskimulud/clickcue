import { idbGet, idbSet } from '../../web/src/lib/storage';
import type { CueAudio, Project } from '../../web/src/lib/types';
import { cloudApi } from '../src/cloudApi';
import type { Loaded } from '../src/songContent';
import { SongSync, type SyncOptions } from '../src/songSync';
import { browserStore } from '../src/syncStore';

// Connects the sync engine to the storage of the Studio on this page. Studio has
// no sync controls yet, so a test calls these functions and then reloads.
async function start() {
  const session = (await (await fetch('/account/get-session')).json()) as { user: { id: string } };
  const account = session.user.id;
  const options: SyncOptions = { account, api: cloudApi(account), store: browserStore() };
  let sync = await SongSync.resume(options, await saved());

  async function saved(): Promise<Loaded> {
    const project = (await idbGet<Project>('kv', 'current'))!;
    const audio: Record<string, CueAudio> = {};
    for (const key of Object.keys(project.audio))
      audio[key] = (await idbGet<CueAudio>('tts', key))!;
    return { project, audio };
  }
  async function keep(song: Loaded | undefined) {
    if (!song) return;
    for (const [key, item] of Object.entries(song.audio)) await idbSet('tts', key, item);
    await idbSet('kv', 'current', song.project);
  }
  return {
    async enable() {
      sync = await SongSync.enable(options, await saved());
      return sync.run();
    },
    async run() {
      await sync!.edited(await saved());
      return sync!.run();
    },
    async open(title: string) {
      const songs = await options.api.list();
      await keep(
        await SongSync.open(
          options,
          songs.find((song) => song.title === title)!,
        ),
      );
    },
    async resolve(choice: 'mine' | 'theirs' | 'both') {
      await sync!.edited(await saved());
      await keep(await sync!.resolve(choice));
    },
    stop: () => sync!.stop(),
    removeFromCloud: () => sync!.removeFromCloud(),
  };
}

export type SyncPage = Awaited<ReturnType<typeof start>>;
Object.assign(window, { startSync: start });
