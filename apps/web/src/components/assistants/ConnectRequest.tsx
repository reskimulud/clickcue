'use client';

import { useEffect, useState } from 'react';
import { useText } from '@/components/hooks/useText';
import { changeAccount, googleUrl } from '@/lib/accounts';
import { answer, loadRequest, errorKey, speechLimit, type ConsentRequest } from '@/lib/assistants';
import { formatNumber } from '@/lib/format';
import AccountNotice from '@/components/studio/account/AccountNotice';
import { GoogleIcon, UiIcon } from '@/components/studio/StudioIcons';

export default function ConnectRequest() {
  const { tt } = useText();
  const [request, setRequest] = useState<ConsentRequest>();
  const [failure, setFailure] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void loadRequest(location.search.slice(1), signal).then(
      (result) => {
        if (!signal.aborted) setRequest(result);
      },
      (error) => {
        if (!signal.aborted) setFailure(errorKey(error));
      },
    );
    // Going back from an assistant must never restore a previous approval form.
    function restored(event: PageTransitionEvent) {
      if (event.persisted) location.reload();
    }
    window.addEventListener('pageshow', restored);
    return () => {
      controller.abort();
      window.removeEventListener('pageshow', restored);
    };
  }, []);
  const requester = request ? request.app.name || request.clientHost : '';
  const requesterInitial = requester.trim().slice(0, 1).toUpperCase() || '?';
  return (
    <div className="connect-layout">
      <section className="connect-info">
        {request && (
          <div className="connect-origin" aria-hidden="true">
            <span className="brand-mark" />
            <UiIcon name="swap" size={14} />
            <span className="connect-origin-app">{requesterInitial}</span>
          </div>
        )}
        <h1>{tt('assistant.title')}</h1>
        {failure ? (
          <p role="alert">{tt(failure)}</p>
        ) : !request ? (
          <p role="status">{tt('assistant.loading')}</p>
        ) : (
          <>
            <div className="connect-identity">
              <h2>
                <bdi>{requester}</bdi>
              </h2>
              <p className="connect-host-pill">
                <UiIcon name="link" size={14} />
                <span>
                  {tt('assistant.domain')} · <strong dir="ltr">{request.clientHost}</strong>
                </span>
              </p>
            </div>
            <p>{tt('assistant.read')}</p>
            <p className="connect-warning">
              <UiIcon name="warning" size={18} />
              <span>{tt('assistant.warning')}</span>
            </p>
            {request.callback.protocol === 'http:' && (
              <p className="connect-warning">
                <UiIcon name="warning" size={18} />
                <span>{tt('assistant.local', request.callback.host)}</span>
              </p>
            )}
            <p className="connect-fact">
              <UiIcon name="stopwatch" size={18} />
              <span>{tt('assistant.duration')}</span>
            </p>
            <p className="connect-fact">
              <UiIcon name="swap" size={18} />
              <span>{tt('assistant.reconnect')}</span>
            </p>
            <AccountNotice tt={tt} />
          </>
        )}
      </section>
      {request && <Consent request={request} />}
    </div>
  );
}

function Consent({ request }: { request: ConsentRequest }) {
  const { tt, locale } = useText();
  const { user, app, query, songs } = request;
  const [selected, setSelected] = useState<string[]>([]);
  const [drafts, setDrafts] = useState(false);
  const [speech, setSpeech] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (error === 'account.changed' || (error === 'account.error' && switching)) {
    return (
      <div className="connect-card">
        <p role="alert">{tt(error)}</p>
        <button className="btn subtle" onClick={() => location.reload()}>
          {tt('account.retry')}
        </button>
      </div>
    );
  }
  async function submit(action: 'allow' | 'deny' | 'login') {
    if (busy) return;
    setBusy(true);
    setError('');
    const signal = AbortSignal.timeout(30000);
    try {
      if (action === 'login') {
        if (user && (await changeAccount('sign-out', user.id, signal)) !== 'done') {
          location.reload();
          return;
        }
        location.replace(await googleUrl(signal, query));
      } else {
        const choice = action === 'allow' ? { songs: selected, drafts, speech } : null;
        location.replace(await answer(request, choice, signal));
      }
    } catch (reason) {
      setBusy(false);
      setError(action === 'login' ? 'account.error' : errorKey(reason));
    }
  }
  return (
    <div className="connect-card">
      <fieldset disabled={busy} aria-busy={busy} aria-label={tt('assistant.title')}>
        {user && (
          <div className="connect-owner">
            <div className="connect-owner-profile">
              <span className="connect-owner-avatar" aria-hidden="true">
                {user.email.slice(0, 1).toUpperCase()}
              </span>
              <div>
                <span>{tt('account.signedIn')}</span>
                <strong>{user.email}</strong>
              </div>
            </div>
            <button
              className="btn subtle"
              onClick={() => {
                setSwitching(!switching);
                setAgreed(false);
                setSelected([]);
                setDrafts(false);
                setSpeech(false);
                setError('');
              }}
            >
              {tt(switching ? 'account.cancel' : 'account.switch')}
            </button>
          </div>
        )}
        {!user || switching ? (
          <>
            <p className="account-consent-lead">
              {tt(switching ? 'account.switchInfo' : 'assistant.login')}
            </p>
            <label className="account-consent">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
              />
              {tt('account.consent')}
            </label>
            <button className="btn primary" disabled={!agreed} onClick={() => void submit('login')}>
              <GoogleIcon size={18} />
              {tt('account.google')}
            </button>
          </>
        ) : (
          <>
            {songs.length ? (
              <>
                <fieldset className="connect-songs">
                  <legend>
                    <span>{tt('assistant.songs')}</span>
                    <span className="connect-count">
                      {selected.length} / {songs.length}
                    </span>
                  </legend>
                  {songs.map(({ id, title }) => (
                    <label key={id}>
                      <input
                        type="checkbox"
                        checked={selected.includes(id)}
                        onChange={() =>
                          setSelected((ids) =>
                            ids.includes(id) ? ids.filter((song) => song !== id) : [...ids, id],
                          )
                        }
                      />
                      <UiIcon name="waveform" size={16} />
                      <bdi>{title || tt('sync.untitled')}</bdi>
                    </label>
                  ))}
                </fieldset>
                {app.drafts && (
                  <fieldset className="connect-options">
                    <legend>{tt('assistant.options')}</legend>
                    <div className="connect-option">
                      <label>
                        <input
                          type="checkbox"
                          checked={drafts}
                          onChange={(event) => {
                            setDrafts(event.target.checked);
                            setSpeech(false);
                          }}
                          aria-describedby="draft-info"
                        />
                        {tt('assistant.drafts')}
                      </label>
                      <p id="draft-info">{tt('assistant.review')}</p>
                    </div>
                    {app.speech && (
                      <div className="connect-option">
                        <label>
                          <input
                            type="checkbox"
                            checked={speech}
                            disabled={!drafts}
                            onChange={(event) => setSpeech(event.target.checked)}
                            aria-describedby="speech-info"
                          />
                          {tt('assistant.speech')}
                        </label>
                        <p id="speech-info">
                          {tt('assistant.budget', formatNumber(speechLimit, locale))}
                        </p>
                      </div>
                    )}
                  </fieldset>
                )}
              </>
            ) : (
              <p>{tt('assistant.none')}</p>
            )}
            <div className="connect-actions">
              <button className="btn subtle" onClick={() => void submit('deny')}>
                {tt('assistant.deny')}
              </button>
              {!!songs.length && (
                <button
                  className="btn primary"
                  disabled={!selected.length}
                  onClick={() => void submit('allow')}
                >
                  {tt('assistant.allow')}
                </button>
              )}
            </div>
            <p className="connect-hint">
              <UiIcon name="info" size={16} />
              <span>
                {tt(
                  !selected.length && songs.length ? 'assistant.choose' : 'assistant.return',
                  request.callback.host,
                )}
              </span>
            </p>
          </>
        )}
      </fieldset>
      {error && <p role="alert">{tt(error)}</p>}
    </div>
  );
}
