import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { useAccount } from '../hooks/useAccount';
import type { Translate } from '../types';
import AccountNotice from './AccountNotice';

type Props = { tt: Translate; account: ReturnType<typeof useAccount>; sync: boolean };

function LocalData({ tt }: { tt: Translate }) {
  return (
    <div className="account-local">
      <strong>{tt('account.device')}</strong>
      <p>{tt('account.local')}</p>
    </div>
  );
}

export function Consent({ tt, account, sync }: Props) {
  const [agreed, setAgreed] = useState(false);
  return (
    <>
      <p>
        {tt('account.benefit')} {sync && tt('account.intro')}{' '}
        {process.env.CLICKCUE_MCP === 'on' && tt('account.assistantBenefit')}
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
        {tt('account.google')}
      </button>
      <LocalData tt={tt} />
    </>
  );
}

export default function AccountSettings(props: Props) {
  const { tt, account } = props;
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
  return (
    <div className="account-settings">
      <section className={mode !== 'switch' ? 'account-row' : undefined}>
        <h2>{tt('account.signedIn')}</h2>
        <strong>{user?.email}</strong>
        {mode === 'switch' ? (
          <>
            {back}
            <Consent {...props} />
          </>
        ) : (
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
        )}
      </section>
      {mode !== 'switch' && (
        <>
          <section className="account-row">
            <h2>{tt('account.security')}</h2>
            <button
              type="button"
              className="btn subtle"
              disabled={!!mode}
              onClick={() => void run('revoke-other-sessions')}
            >
              {tt('account.revoke')}
            </button>
            {message === 'revoked' && <p role="status">{tt('account.revoked')}</p>}
          </section>
          <section>
            <h2>{tt('account.privacyTitle')}</h2>
            <LocalData tt={tt} />
            <AccountNotice tt={tt} />
          </section>
          <section className={mode === 'delete' ? 'account-danger' : 'account-danger account-row'}>
            <h2>{tt(mode === 'delete' ? 'account.confirmTitle' : 'account.delete')}</h2>
            {mode === 'delete' ? (
              <>
                <p>{tt('account.warning')}</p>
                {message === 'recent' && <p role="status">{tt('account.recent')}</p>}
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
                    className="btn subtle danger"
                    onClick={() => void run('delete-user')}
                  >
                    {tt('account.confirm')}
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                className="btn subtle danger"
                disabled={!!mode}
                ref={deleteButton}
                onClick={() => {
                  opener.current = 'delete';
                  setMode('delete');
                }}
              >
                {tt('account.delete')}
              </button>
            )}
          </section>
        </>
      )}
    </div>
  );
}
