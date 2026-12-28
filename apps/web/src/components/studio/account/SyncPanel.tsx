import { useState } from 'react';
import type { SyncStatus } from '@/lib/songSync';
import type { StudioSync } from '@/lib/studioSync';
import type { Translate } from '../types';

type Props = { sync: StudioSync; status: SyncStatus; title: string; tt: Translate };

export default function SyncPanel({ sync, status, title, tt }: Props) {
  const [mode, setMode] = useState<'enable' | 'stop' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    if (!mode || busy) return;
    setBusy(true);
    await sync.action(mode);
    setMode(null);
    setBusy(false);
  }
  return (
    <section className="song-sync" aria-label={tt('sync.title')}>
      <h3>{tt('sync.title')}</h3>
      <strong>{title || tt('sync.untitled')}</strong>
      <p role="status">{tt('sync.' + status)}</p>
      {mode ? (
        <>
          <p>{tt('sync.info.' + mode)}</p>
          <div>
            <button
              type="button"
              className="btn subtle"
              disabled={busy}
              onClick={() => setMode(null)}
            >
              {tt('account.cancel')}
            </button>
            <button
              type="button"
              className={'btn ' + (mode === 'enable' ? 'primary' : 'subtle danger')}
              disabled={busy}
              onClick={() => void confirm()}
            >
              {busy ? tt('account.busy') : tt('sync.confirm.' + mode)}
            </button>
          </div>
        </>
      ) : status === 'off' || status === 'setupFailed' ? (
        <button type="button" className="btn primary" onClick={() => setMode('enable')}>
          {tt('sync.enable')}
        </button>
      ) : (
        <div>
          {status !== 'removed' && (
            <button type="button" className="btn subtle" onClick={() => void sync.action('retry')}>
              {tt('sync.retry')}
            </button>
          )}
          <button type="button" className="btn subtle" onClick={() => setMode('stop')}>
            {tt('sync.stop')}
          </button>
          {status !== 'removed' && (
            <button type="button" className="btn subtle danger" onClick={() => setMode('delete')}>
              {tt('sync.delete')}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
