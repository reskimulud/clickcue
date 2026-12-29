import { useLayoutEffect, useRef, useState } from 'react';
import DraftReview from '@/components/assistants/DraftReview';
import ConnectedAssistants from '@/components/assistants/ConnectedAssistants';
import AccountNotice from './AccountNotice';
import ShareButton from '@/components/sharing/ShareDialog';
import CloudPanel, { type CloudActions } from './CloudPanel';
import SyncPanel from './SyncPanel';
import { useAccount } from '../hooks/useAccount';
import type { StudioProject } from '../hooks/useProject';
import type { Translate } from '../types';

type Props = { tt: Translate; state: StudioProject } & Omit<CloudActions, 'close'>;
type Account = ReturnType<typeof useAccount>;

function Person() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <circle cx="12" cy="7" r="4" />
      <path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" />
    </svg>
  );
}

function Consent({ tt, account }: { tt: Translate; account: Account }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <>
      <p>{tt('account.intro')}</p>
      {account.user && <p>{tt('account.switchInfo')}</p>}
      <AccountNotice tt={tt} />
      <label className="account-consent">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
        />
        {tt('account.consent')}
      </label>
      <button
        type="button"
        className="btn primary"
        disabled={!agreed}
        onClick={() => void account.run('signIn')}
      >
        {tt('account.google')}
      </button>
    </>
  );
}

function AccountPanel({
  tt,
  account,
  state,
  cloud,
}: {
  cloud: CloudActions;
  tt: Translate;
  account: Account;
  state: StudioProject;
}) {
  const { user, message, session, run, check } = account;
  const [mode, setMode] = useState<'manage' | 'switch' | 'delete'>('manage');
  if (!user)
    return (
      <>
        <p role="status">{tt('account.' + session)}</p>
        {session === 'unavailable' ? (
          <button type="button" className="btn subtle" onClick={check}>
            {tt('account.retry')}
          </button>
        ) : (
          session !== 'checking' && <Consent tt={tt} account={account} />
        )}
      </>
    );
  const cancel = (
    <button type="button" className="btn subtle" onClick={() => setMode('manage')}>
      {tt('account.cancel')}
    </button>
  );
  return (
    <>
      <div className="account-identity">
        <span>{tt('account.signedIn')}</span>
        <strong>{user.email}</strong>
      </div>
      {mode === 'switch' ? (
        <>
          <Consent tt={tt} account={account} />
          {cancel}
        </>
      ) : mode === 'delete' ? (
        <>
          <h3>{tt('account.confirmTitle')}</h3>
          <p>{tt('account.warning')}</p>
          {cancel}
          {message === 'recent' ? (
            <button type="button" className="btn primary" onClick={() => setMode('switch')}>
              {tt('account.again')}
            </button>
          ) : (
            <button
              type="button"
              className="btn subtle danger"
              onClick={() => void run('delete-user')}
            >
              {tt('account.confirm')}
            </button>
          )}
        </>
      ) : (
        <>
          {state.sync && (
            <SyncPanel
              key={state.project.id}
              sync={state.sync}
              status={state.syncStatus}
              title={state.project.song.title}
              tt={tt}
            />
          )}
          {process.env.CLICKCUE_MCP === 'on' &&
            state.sync &&
            cloud.openCloud &&
            !state.history.dragging &&
            !['off', 'setupFailed', 'removed'].includes(state.syncStatus) && (
              <DraftReview
                key={state.project.id}
                state={state}
                owner={user.id}
                locale={cloud.locale}
                tt={tt}
              />
            )}
          {process.env.CLICKCUE_SHARING === 'on' &&
            state.sync &&
            cloud.openCloud &&
            !['off', 'setupFailed', 'removed'].includes(state.syncStatus) && (
              <ShareButton key={state.project.id} sync={state.sync} />
            )}
          {state.sync && (
            <CloudPanel
              key={state.project.id}
              sync={state.sync}
              status={state.syncStatus}
              current={state.project.id}
              tt={tt}
              {...cloud}
            />
          )}
          {process.env.CLICKCUE_MCP === 'on' && <ConnectedAssistants owner={user.id} />}
          <button type="button" className="btn subtle" onClick={() => setMode('switch')}>
            {tt('account.switch')}
          </button>
          <button type="button" className="btn subtle" onClick={() => void run('sign-out')}>
            {tt('account.signOut')}
          </button>
          <button
            type="button"
            className="btn subtle"
            onClick={() => void run('revoke-other-sessions')}
          >
            {tt('account.revoke')}
          </button>
          <button type="button" className="btn subtle danger" onClick={() => setMode('delete')}>
            {tt('account.delete')}
          </button>
        </>
      )}
    </>
  );
}

export default function AccountControls({ tt, state, backup, locale, openCloud }: Props) {
  const account = useAccount(state.flushSave, state.sync);
  const { user, message, busy } = account;
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(Boolean(message));
  useLayoutEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="btn subtle small account-trigger"
        aria-haspopup="dialog"
        data-active={!!user}
        data-sync={state.sync && user ? state.syncStatus : undefined}
        title={state.sync && user ? tt('sync.' + state.syncStatus) : undefined}
        onClick={() => {
          setOpen(true);
          account.check();
        }}
      >
        <Person />
        {tt('account.title')}
      </button>
      <dialog
        className="account-dialog"
        ref={dialog}
        aria-labelledby="account-title"
        onClose={(event) => {
          if (event.currentTarget !== event.target) return;
          setOpen(false);
          account.dismiss();
        }}
      >
        <header>
          <h2 id="account-title">
            <Person />
            {tt('account.title')}
          </h2>
          <button
            type="button"
            className="account-close"
            aria-label={tt('account.close')}
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        <div role="status" className="account-status">
          {busy ? tt('account.busy') : message && tt('account.' + message)}
        </div>
        {message === 'saveFailed' && (
          <button type="button" className="btn subtle" onClick={backup}>
            {tt('account.backup')}
          </button>
        )}
        <fieldset disabled={busy} aria-label={tt('account.title')}>
          {open && (
            <AccountPanel
              key={user?.id ?? 'guest'}
              tt={tt}
              account={account}
              state={state}
              cloud={{ backup, locale, openCloud, close: () => dialog.current?.close() }}
            />
          )}
        </fieldset>
        <footer>
          <strong>{tt('account.device')}</strong>
          <p>{tt('account.local')}</p>
        </footer>
      </dialog>
    </>
  );
}
