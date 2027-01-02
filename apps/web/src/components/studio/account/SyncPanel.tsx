import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { SyncStatus } from '@/lib/songSync';
import type { StudioSync } from '@/lib/studioSync';
import { UiIcon } from '../StudioIcons';
import type { Translate } from '../types';
import LibraryDetail from './LibraryDetail';

type Props = {
  sync: StudioSync;
  status: SyncStatus;
  title: string;
  tt: Translate;
  children: ReactNode;
  initiallyOpen: boolean;
};
type Mode = 'manage' | 'enable' | 'stop' | 'delete';

function tone(status: SyncStatus) {
  switch (status) {
    case 'off':
      return 'local';
    case 'synced':
      return 'success';
    case 'changed':
    case 'waiting':
    case 'update':
      return 'info';
    case 'conflict':
    case 'removed':
    case 'signed-out':
    case 'outdated':
      return 'warning';
    default:
      return 'error';
  }
}

export default function SyncPanel({ sync, status, title, tt, children, initiallyOpen }: Props) {
  const [busy, setBusy] = useState(false);
  const previous = useRef<Mode | null>(null);
  const options = useRef<HTMLDivElement>(null);
  const canEnable = status === 'off' || status === 'setupFailed';
  const entry = canEnable ? 'enable' : 'manage';
  const [mode, setMode] = useState<Mode | undefined>(initiallyOpen ? entry : undefined);
  const removed = status === 'removed';

  useLayoutEffect(() => {
    if (mode === 'manage' && previous.current)
      options.current
        ?.querySelector<HTMLButtonElement>(`[data-mode="${previous.current}"]`)
        ?.focus();
  }, [mode]);

  function dismiss() {
    setMode(undefined);
    previous.current = null;
  }
  function back() {
    if (mode === 'delete' || mode === 'stop') setMode('manage');
    else dismiss();
  }
  async function confirm(action: Exclude<Mode, 'manage'> | 'retry') {
    if (busy) return;
    setBusy(true);
    await sync.action(action);
    setBusy(false);
    dismiss();
  }
  return (
    <section className="song-sync" aria-label={tt('sync.title')}>
      <h2>
        <UiIcon name="waveform" size={19} />
        {tt('sync.title')}
      </h2>
      <div className="active-song">
        <strong>{title}</strong>
        <p role="status" data-tone={tone(status)}>
          <UiIcon
            name={status === 'synced' ? 'check' : status === 'waiting' ? 'stopwatch' : 'info'}
            size={18}
          />
          {tt('sync.' + status)}
        </p>
      </div>
      <div className="library-actions">
        {children}
        <button
          data-sync-trigger
          type="button"
          className={'btn ' + (canEnable ? 'primary' : 'subtle')}
          aria-haspopup="dialog"
          onClick={() => setMode(entry)}
        >
          {!canEnable && <UiIcon name="swap" size={18} />}
          {tt('sync.' + entry)}
        </button>
      </div>
      {mode && (
        <LibraryDetail
          sheet
          heading={tt('sync.' + mode)}
          title={title}
          tt={tt}
          busy={busy}
          back={back}
        >
          {mode === 'manage' ? (
            <div className="sync-options" ref={options}>
              {!removed && (
                <button
                  type="button"
                  className="btn subtle"
                  disabled={busy}
                  onClick={() => void confirm('retry')}
                >
                  {tt('sync.retry')}
                </button>
              )}
              {(['stop', 'delete'] as const).map((action) =>
                action === 'delete' && removed ? null : (
                  <button
                    key={action}
                    data-mode={action}
                    type="button"
                    className={action === 'delete' ? 'btn danger' : 'btn subtle'}
                    disabled={busy}
                    onClick={() => {
                      previous.current = action;
                      setMode(action);
                    }}
                  >
                    {tt('sync.' + action)}
                  </button>
                ),
              )}
            </div>
          ) : (
            <>
              <p>{tt('sync.info.' + mode)}</p>
              <div className="library-actions">
                <button
                  type="button"
                  data-cancel
                  className="btn subtle"
                  disabled={busy}
                  onClick={back}
                >
                  {tt('account.cancel')}
                </button>
                <button
                  type="button"
                  className={mode === 'delete' ? 'btn danger' : 'btn primary'}
                  disabled={busy || (mode === 'delete' && removed)}
                  onClick={() => void confirm(mode)}
                >
                  {tt('sync.confirm.' + mode)}
                </button>
              </div>
            </>
          )}
          {busy && <p role="status">{tt('account.busy')}</p>}
        </LibraryDetail>
      )}
    </section>
  );
}
