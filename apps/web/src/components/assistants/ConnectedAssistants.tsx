import { useEffect, useRef, useState } from 'react';
import { useText } from '@/components/hooks/useText';
import { connections, disconnect, errorKey, speechLimit, type Connection } from '@/lib/assistants';

export default function ConnectedAssistants({ owner }: { owner: string }) {
  const { tt } = useText();
  const summary = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <details className="assistant-list" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary ref={summary}>{tt('assistant.list')}</summary>
      {open && <Connections owner={owner} restore={() => summary.current?.focus()} />}
    </details>
  );
}

function Connections({ owner, restore }: { owner: string; restore: () => void }) {
  const { tt, locale, date } = useText();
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
      restore();
    } catch (error) {
      setFailure(errorKey(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div role="status">{removed && tt('assistant.disconnected', removed)}</div>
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
                        Math.max(0, speechLimit - characters).toLocaleString(locale),
                        speechLimit.toLocaleString(locale),
                      )}
                    </p>
                  )}
                  <time dateTime={expiresAt}>{tt('assistant.until', date(expiresAt))}</time>
                  <button
                    type="button"
                    className="btn subtle danger"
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
    </>
  );
}
