import { cloudApi } from '../src/cloudApi';
import { SongSync, type SyncOptions } from '../src/songSync';
import { savedSong, saveSong } from '../src/studioStorage';
import { browserStore } from '../src/syncStore';

// Connects the sync engine to the storage of the Studio on this page. Studio has
// no sync controls yet, so a test calls these functions and then reloads.
async function start() {
  const session = (await (await fetch('/account/get-session')).json()) as { user: { id: string } };
  const account = session.user.id;
  const options: SyncOptions = { account, api: cloudApi(account), store: browserStore() };
  let sync = await SongSync.resume(options, await saved());

  async function saved() {
    return (await savedSong())!;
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
      const found = songs.find((song) => song.title === title)!;
      await saveSong(await SongSync.open(options, found));
    },
    async resolve(choice: 'mine' | 'theirs' | 'both') {
      await sync!.edited(await saved());
      const song = await sync!.resolve(choice);
      if (song) await saveSong(song);
    },
    stop: () => sync!.stop(),
    removeFromCloud: () => sync!.removeFromCloud(),
  };
}

export type SyncPage = Awaited<ReturnType<typeof start>>;
Object.assign(window, { startSync: start });
