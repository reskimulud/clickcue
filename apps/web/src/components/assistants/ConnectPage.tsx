'use client';

import { useEffect, useState } from 'react';
import Brand from '@/components/Brand';
import LanguageToggle from '@/components/LanguageToggle';
import { useText } from '@/components/hooks/useText';
import { changeAccount, googleUrl } from '@/lib/accounts';
import { answer, loadRequest, errorKey, speechLimit, type ConsentRequest } from '@/lib/assistants';
import AccountNotice from '@/components/studio/account/AccountNotice';

const enabled = process.env.CLICKCUE_MCP === 'on';

export default function ConnectPage() {
  const { tt, locale, changeLocale } = useText();
  const [request, setRequest] = useState<ConsentRequest>();
  const [failure, setFailure] = useState('');
  useEffect(() => {
    if (!enabled) return;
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
  return (
    <main className="connect-page">
      <header>
        <Brand locale={locale} />
        <LanguageToggle locale={locale} onChange={changeLocale} label={tt('shared.language')} />
      </header>
      <div className="connect-layout">
        <section className="connect-info">
          <h1>{tt('assistant.title')}</h1>
          {!enabled ? (
            <p>{tt('assistant.disabled')}</p>
          ) : failure ? (
            <p role="alert">{tt(failure)}</p>
          ) : !request ? (
            <p role="status">{tt('assistant.loading')}</p>
          ) : (
            <>
              <div className="connect-identity">
                <svg
                  width="36"
                  height="36"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 2 3.5 5v6c0 5.5 4 9 8.5 11 4.5-2 8.5-5.5 8.5-11V5z" />
                  <path d="m8 11.5 2.7 2.7L16 9" />
                </svg>
                <div>
                  <h2>
                    <bdi>{request.app.name || request.callback.host}</bdi>
                  </h2>
                  <p>
                    {tt('assistant.domain')} · <strong dir="ltr">{request.callback.host}</strong>
                  </p>
                </div>
              </div>
              <p>{tt('assistant.read')}</p>
              <p className="connect-warning">{tt('assistant.warning')}</p>
              <p>{tt('assistant.duration')}</p>
              <p>{tt('assistant.reconnect')}</p>
              <AccountNotice tt={tt} />
            </>
          )}
        </section>
        {request && <Consent request={request} />}
      </div>
    </main>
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
            <div>
              {tt('account.signedIn')}
              <strong>{user.email}</strong>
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
            <p>{tt(switching ? 'account.switchInfo' : 'assistant.login')}</p>
            <label>
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
              />
              {tt('account.consent')}
            </label>
            <button className="btn primary" disabled={!agreed} onClick={() => void submit('login')}>
              {tt('account.google')}
            </button>
          </>
        ) : (
          <>
            {songs.length ? (
              <>
                <fieldset className="connect-songs">
                  <legend>
                    {tt('assistant.songs')}{' '}
                    <span>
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
                      <bdi>{title || tt('sync.untitled')}</bdi>
                    </label>
                  ))}
                </fieldset>
                {app.drafts && (
                  <fieldset className="connect-options">
                    <legend>{tt('assistant.options')}</legend>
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
                    {app.speech && (
                      <>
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
                          {tt('assistant.budget', speechLimit.toLocaleString(locale))}
                        </p>
                      </>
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
              {tt(
                !selected.length && songs.length ? 'assistant.choose' : 'assistant.return',
                request.callback.host,
              )}
            </p>
          </>
        )}
      </fieldset>
      {error && <p role="alert">{tt(error)}</p>}
    </div>
  );
}
