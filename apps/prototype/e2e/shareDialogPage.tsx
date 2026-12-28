import '../src/share/share.css';
import { createRoot } from 'react-dom/client';
import { cloudApi } from '../src/cloudApi';
import ShareDialog from '../src/share/ShareDialog';
import { SongSync } from '../src/songSync';
import { savedSong } from '../src/studioStorage';
import { browserStore } from '../src/syncStore';

// Opens the owner's dialog over the Studio on this page. Studio has no button
// for it yet. The song must be synced, as the button would require.
async function open() {
  const session = (await (await fetch('/account/get-session')).json()) as { user: { id: string } };
  const account = session.user.id;
  const api = cloudApi(account);
  const sync = await SongSync.resume({ account, api, store: browserStore() }, (await savedSong())!);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const close = () => {
    root.unmount();
    host.remove();
  };
  root.render(<ShareDialog sync={sync!} api={api} close={close} />);
}

Object.assign(window, { openShareDialog: open });
