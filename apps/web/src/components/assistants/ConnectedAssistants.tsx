import { useEffect, useRef, useState } from 'react';
import { useText } from '@/components/hooks/useText';
import { formatNumber } from '@/lib/format';
import { connections, disconnect, errorKey, speechLimit, type Connection } from '@/lib/assistants';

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
              return (
                <li key={id}>
                  <h3>
                    <bdi>{name || host}</bdi>
                  </h3>
                  <strong dir="ltr">{host}</strong>
                  <p>{tt(drafts ? 'assistant.write' : 'assistant.readOnly')}</p>
                  <p>{songs.length ? songs.join(', ') : tt('assistant.removed')}</p>
                  {speech && (
                    <p>
                      {tt(
                        'assistant.remaining',
                        formatNumber(Math.max(0, speechLimit - characters), locale),
                        formatNumber(speechLimit, locale),
                      )}
                    </p>
                  )}
                  <time dateTime={expiresAt} title={fullDate(expiresAt)}>
                    {tt('assistant.until', date(expiresAt))}
                  </time>
                  <button
                    type="button"
                    className="btn danger"
                    aria-label={tt('assistant.disconnectName', host)}
                    disabled={busy}
                    onClick={() => void remove(id, host)}
                  >
                    {tt('assistant.disconnect')}
                  </button>
                </li>
              );
            })}
          </ul>
          <p>{tt('assistant.manage')}</p>
          <p>{tt('assistant.privacy')}</p>
        </>
      )}
    </section>
  );
}
