import { useEffect, useRef, useState } from 'react';
import { useText } from '@/components/hooks/useText';
import { formatNumber } from '@/lib/format';
import { connections, disconnect, errorKey, speechLimit, type Connection } from '@/lib/assistants';
import { UiIcon } from '../studio/StudioIcons';

export default function ConnectedAssistants({ owner }: { owner: string }) {
  const { tt, locale, date, fullDate } = useText();
  const heading = useRef<HTMLHeadingElement>(null);
  const [rows, setRows] = useState<Connection[]>();
  const [removed, setRemoved] = useState('');
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void connections(owner, signal).then(
      (list) => {
        if (!signal.aborted) {
          setRows(list);
          setFailure('');
        }
      },
      (error) => {
        if (!signal.aborted) {
          setFailure(errorKey(error));
          setRows(undefined);
        }
      },
    );
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener('focus', refresh);
    return () => {
      controller.abort();
      window.removeEventListener('focus', refresh);
    };
  }, [owner, version]);
  async function remove(id: string, host: string) {
    setBusy(true);
    setRemoved('');
    try {
      await disconnect(owner, id, AbortSignal.timeout(12000));
      setRemoved(host);
      setRows((current) => current?.filter((row) => row.id !== id));
      setVersion((v) => v + 1);
      heading.current?.focus();
    } catch (error) {
      setFailure(errorKey(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="assistant-list">
      <h2 ref={heading} tabIndex={-1}>
        {tt('assistant.list')}
        {rows && <span className="count-badge assistant-count">{rows.length}</span>}
      </h2>
      <div role="status">
        {busy ? tt('account.busy') : removed && tt('assistant.disconnected', removed)}
      </div>
      {failure ? (
        <div role="alert">
          <p>{tt(failure)}</p>
          <button type="button" className="btn subtle" onClick={() => setVersion((v) => v + 1)}>
            {tt('account.retry')}
          </button>
        </div>
      ) : !rows ? (
        <p role="status">{tt('assistant.loading')}</p>
      ) : !rows.length ? (
        <p>{tt('assistant.empty')}</p>
      ) : (
        <>
          <ul>
            {rows.map(({ id, client, name, songs, drafts, speech, characters, expiresAt }) => {
              const host = new URL(client).host;
              const label = name || host;
              const initial = label.trim().slice(0, 1).toUpperCase() || '?';
              const remaining = Math.min(speechLimit, Math.max(0, speechLimit - characters));
              return (
                <li key={id} className="assistant-card">
                  <div className="assistant-card-head">
                    <div className="assistant-card-identity">
                      <span className="assistant-tile" aria-hidden="true">
                        {initial}
                      </span>
                      <div className="assistant-card-title">
                        <h3>
                          <bdi>{label}</bdi>
                        </h3>
                        <strong dir="ltr">{host}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn danger assistant-disconnect"
                      aria-label={tt('assistant.disconnectName', host)}
                      disabled={busy}
                      onClick={() => void remove(id, host)}
                    >
                      <UiIcon name="disconnect" size={16} />
                      {tt('assistant.disconnect')}
                    </button>
                  </div>
                  <dl className="assistant-meta">
                    <div>
                      <dt>{tt('assistant.permissions')}</dt>
                      <dd>{tt(drafts ? 'assistant.write' : 'assistant.readOnly')}</dd>
                    </div>
                    <div>
                      <dt>{tt('assistant.songAccess')}</dt>
                      <dd>
                        {songs.length ? (
                          <span className="assistant-songs">
                            {songs.map((song) => (
                              <span key={song} className="assistant-song">
                                {song}
                              </span>
                            ))}
                          </span>
                        ) : (
                          tt('assistant.removed')
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>{tt('assistant.expires')}</dt>
                      <dd>
                        <time dateTime={expiresAt} title={fullDate(expiresAt)}>
                          {date(expiresAt)}
                        </time>
                      </dd>
                    </div>
                  </dl>
                  {speech && (
                    <div className="assistant-quota">
                      <div className="assistant-quota-row">
                        <span>{tt('assistant.remainingLabel')}</span>
                        <span>
                          {tt(
                            'assistant.remainingCount',
                            formatNumber(remaining, locale),
                            formatNumber(speechLimit, locale),
                          )}
                        </span>
                      </div>
                      <progress
                        max={speechLimit}
                        value={remaining}
                        aria-label={tt('assistant.quota')}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="assistant-info">
            <UiIcon name="info" size={20} />
            <div>
              <p className="assistant-info-title">{tt('assistant.manage')}</p>
              <p>{tt('assistant.privacy')}</p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
