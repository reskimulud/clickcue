import { useCallback, useEffect, useRef, useState } from 'react';
import { assistantApi, type AssistantApi, type Connection } from '../assistantApi';
import { SyncError, type Failure } from '../cloudApi';
import { MAX_SPEECH_CHARACTERS } from '../draft';
import PageHeader from './PageHeader';
import { signedInUser } from './session';
import { useText } from './useText';

const reason = (error: unknown): Failure => (error instanceof SyncError ? error.reason : 'waiting');

/** Every assistant that can read songs of this account, and the way to stop it. */
export default function ConnectedAssistants() {
  const { tt, date, number } = useText();
  const heading = useRef<HTMLHeadingElement>(null);
  const [state, setState] = useState<{ api: AssistantApi; list: Connection[] }>();
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState<Failure>();

  const load = useCallback(async () => {
    try {
      const user = await signedInUser();
      if (!user) throw new SyncError('signed-out');
      const api = assistantApi(user.id);
      setState({ api, list: await api.list() });
      setFailure(undefined);
    } catch (error) {
      setFailure(reason(error));
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function disconnect(api: AssistantApi, id: string, name: string) {
    try {
      await api.disconnect(id);
      setMessage(tt('list.disconnected', name));
    } catch (error) {
      setMessage(tt(reason(error)));
    }
    await load();
    // The button that had focus is gone.
    heading.current?.focus();
  }

  return (
    <main className="shared-page">
      <PageHeader />
      <h1 ref={heading} tabIndex={-1}>
        {tt('list.title')}
      </h1>
      <p role="status">{message}</p>
      {failure && (
        <div role="alert">
          <p>{tt(failure)}</p>
          <button type="button" onClick={() => void load()}>
            {tt('retry')}
          </button>
        </div>
      )}
      {!state && !failure && <p role="status">{tt('loading')}</p>}
      {state?.list.length === 0 && <p>{tt('list.none')}</p>}
      {state && state.list.length > 0 && (
        <ul className="share-links">
          {state.list.map(({ id, client, name, songs, drafts, speech, characters, expiresAt }) => {
            const app = tt('app', name, new URL(client).host);
            return (
              <li key={id} className="shared-warning card">
                <div>
                  <strong>{app}</strong>
                  <p>{songs.length ? tt('list.songs', songs.join(', ')) : tt('list.no-songs')}</p>
                  <p>{tt(drafts ? 'list.drafts' : 'list.read-only')}</p>
                  <p>
                    {speech
                      ? tt('list.speech', number(characters), number(MAX_SPEECH_CHARACTERS))
                      : tt('list.no-speech')}
                  </p>
                  <p>{tt('list.until', date(expiresAt))}</p>
                </div>
                <button
                  type="button"
                  aria-label={tt('list.disconnect-label', app)}
                  onClick={() => void disconnect(state.api, id, name)}
                >
                  {tt('list.disconnect')}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p>{tt('list.limits')}</p>
    </main>
  );
}
