import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { useAccount } from '../hooks/useAccount';
import { GoogleIcon, UiIcon } from '../StudioIcons';
import type { Translate } from '../types';
import AccountNotice from './AccountNotice';

type Props = { tt: Translate; account: ReturnType<typeof useAccount>; sync: boolean };
type SettingsProps = Props & { avatar?: string };

function LocalData({ tt }: { tt: Translate }) {
  return (
    <div className="account-local">
      <UiIcon name="shield" size={20} />
      <div>
        <strong>{tt('account.device')}</strong>
        <p>{tt('account.local')}</p>
      </div>
    </div>
  );
}

export function Consent({ tt, account, sync }: Props) {
  const [agreed, setAgreed] = useState(false);
  return (
    <>
      <p className="account-consent-lead">
        {account.user ? (
          <>
            {tt('account.benefit')} {sync && tt('account.intro')}{' '}
            {process.env.CLICKCUE_MCP === 'on' && tt('account.assistantBenefit')}
          </>
        ) : (
          tt('account.signInLead')
        )}
      </p>
      {account.user && <strong>{tt('account.switchInfo')}</strong>}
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
        <GoogleIcon size={18} />
        {tt('account.google')}
      </button>
      <LocalData tt={tt} />
    </>
  );
}

export default function AccountSettings(props: SettingsProps) {
  const { tt, account, avatar } = props;
  const { user, run, message, busy } = account;
  const [mode, setMode] = useState<'switch' | 'delete'>();
  const cancel = useRef<HTMLButtonElement>(null);
  const switchButton = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<'switch' | 'delete'>(undefined);
  useLayoutEffect(() => {
    if (mode) cancel.current?.focus();
    else if (opener.current)
      (opener.current === 'switch' ? switchButton : deleteButton).current?.focus();
  }, [mode]);

  function reset() {
    account.dismiss();
    setMode(undefined);
  }
  const cancelMode = useEffectEvent((event: Event) => {
    if (!busy) {
      event.preventDefault();
      reset();
    }
  });
  useLayoutEffect(() => {
    if (!mode) return;
    const page = cancel.current?.closest('dialog');
    const onCancel = (event: Event) => cancelMode(event);
    page?.addEventListener('cancel', onCancel);
    return () => page?.removeEventListener('cancel', onCancel);
  }, [mode]);
  const back = (
    <button type="button" ref={cancel} className="btn subtle" onClick={reset}>
      {tt('account.cancel')}
    </button>
  );
  const initial = avatar || user?.email.slice(0, 1).toUpperCase();
  return (
    <div className="account-settings">
      <section className="account-card">
        <p className="account-eyebrow">{tt('account.title')}</p>
        {mode === 'switch' ? (
          <>
            <div className="account-card-copy">
              <h2>{tt('account.switch')}</h2>
              {back}
            </div>
            <Consent tt={tt} account={account} sync={props.sync} />
          </>
        ) : (
          <div className="account-card-row">
            <div className="account-profile">
              <span className="account-profile-avatar" aria-hidden="true">
                {initial}
              </span>
              <div className="account-profile-text">
                <div className="account-profile-heading">
                  <h2>{tt('account.profile')}</h2>
                  <strong>{user?.email}</strong>
                </div>
                <span className="account-profile-provider">
                  <GoogleIcon size={14} />
                  <span className="provider-desktop">{tt('account.googleConnected')}</span>
                  <span className="provider-mobile">{tt('account.signedInGoogle')}</span>
                </span>
              </div>
            </div>
            <button
              type="button"
              className="btn subtle"
              disabled={!!mode}
              ref={switchButton}
              onClick={() => {
                opener.current = 'switch';
                setMode('switch');
              }}
            >
              {tt('account.switch')}
            </button>
          </div>
        )}
      </section>
      {mode !== 'switch' && (
        <>
          <section className="account-card">
            <p className="account-eyebrow">{tt('account.security')}</p>
            <div className="account-card-row">
              <div className="account-card-copy">
                <h2>{tt('account.securityTitle')}</h2>
                <p>{tt('account.securityInfo')}</p>
                {message === 'revoked' && <p role="status">{tt('account.revoked')}</p>}
              </div>
              <button
                type="button"
                className="btn subtle"
                disabled={!!mode}
                onClick={() => void run('revoke-other-sessions')}
              >
                <UiIcon name="shield" size={18} />
                {tt('account.revoke')}
              </button>
            </div>
          </section>
          <section className="account-card">
            <p className="account-eyebrow">{tt('account.privacyTitle')}</p>
            <div className="account-card-copy">
              <h2>{tt('account.dataTitle')}</h2>
              <p>{tt('account.local')}</p>
            </div>
            <AccountNotice tt={tt} />
          </section>
          <section className="account-card account-danger">
            <p className="account-eyebrow">{tt('account.dangerZone')}</p>
            {mode === 'delete' ? (
              <>
                <div className="account-card-copy">
                  <h2>{tt('account.confirmTitle')}</h2>
                  <p>{tt('account.warning')}</p>
                  {message === 'recent' && <p role="status">{tt('account.recent')}</p>}
                </div>
                <div className="account-danger-actions">
                  {back}
                  {message === 'recent' ? (
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => {
                        account.dismiss();
                        setMode('switch');
                      }}
                    >
                      {tt('account.again')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn danger"
                      onClick={() => void run('delete-user')}
                    >
                      <UiIcon name="trash" size={18} />
                      {tt('account.confirm')}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="account-card-row">
                <div className="account-card-copy">
                  <h2>{tt('account.delete')}</h2>
                  <p>{tt('account.deleteInfo')}</p>
                </div>
                <button
                  type="button"
                  className="btn danger"
                  disabled={!!mode}
                  ref={deleteButton}
                  onClick={() => {
                    opener.current = 'delete';
                    setMode('delete');
                  }}
                >
                  <UiIcon name="trash" size={18} />
                  {tt('account.delete')}
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
