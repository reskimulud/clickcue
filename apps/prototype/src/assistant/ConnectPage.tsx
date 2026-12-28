import { useEffect, useMemo, useState } from 'react';
import { assistantApi } from '../assistantApi';
import { cloudApi, SyncError, type CloudProject, type Failure } from '../cloudApi';
import { MAX_SPEECH_CHARACTERS } from '../draft';
import PageHeader from './PageHeader';
import { signedInUser, type User } from './session';
import { useText } from './useText';

type Request = { query: string; client: string; returnsTo: string; canDraft: boolean };
type State = { user?: User; name: string; songs: CloudProject[] };

const READ = 'songs:read';
const DRAFT = 'drafts:write';

/** The signed request that an assistant sent the musician here with. */
function readRequest(): Request | undefined {
  const query = window.location.search.slice(1);
  const values = new URLSearchParams(query);
  const [client, redirect] = [values.get('client_id') ?? '', values.get('redirect_uri') ?? ''];
  if (!URL.canParse(client) || !URL.canParse(redirect) || !values.has('sig')) return;
  const canDraft = Boolean(values.get('scope')?.split(' ').includes(DRAFT));
  return { query, client, returnsTo: new URL(redirect).host, canDraft };
}

/** Google returns to the original request, which then opens this page again. */
async function signIn({ query }: Request) {
  const response = await fetch('/account/sign-in/social', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: 'google',
      callbackURL: `/account/oauth2/authorize?${query}`,
    }),
  });
  window.location.assign(((await response.json()) as { url: string }).url);
}

async function load({ client }: Request): Promise<State> {
  const user = await signedInUser();
  if (!user) return { name: '', songs: [] };
  const [app, songs] = await Promise.all([
    assistantApi(user.id).app(client),
    cloudApi(user.id).list(),
  ]);
  return { user, name: app.client_name ?? '', songs };
}

/** Sign-in and consent for one assistant. The musician picks its songs here. */
export default function ConnectPage() {
  const { tt } = useText();
  const request = useMemo(readRequest, []);
  const [state, setState] = useState<State>();
  const [failure, setFailure] = useState<Failure>();

  useEffect(() => {
    if (!request) return;
    load(request).then(setState, (error: unknown) =>
      setFailure(error instanceof SyncError ? error.reason : 'waiting'),
    );
  }, [request]);

  const start = () => void signIn(request!).catch(() => setFailure('waiting'));
  const host = request && new URL(request.client).host;
  return (
    <main className="shared-page">
      <PageHeader />
      <h1>{tt('connect.title')}</h1>
      {!request && <p role="alert">{tt('connect.invalid')}</p>}
      {failure && <p role="alert">{tt(failure)}</p>}
      {request && !state && !failure && <p role="status">{tt('loading')}</p>}
      {request && state && (
        <>
          {state.user && <p>{tt('connect.app', state.name || host!)}</p>}
          <p>
            {tt('connect.host')} <strong>{host}</strong>
          </p>
          {state.user ? (
            <Consent request={request} state={state} user={state.user} signIn={start} />
          ) : (
            <>
              <p>{tt('connect.sign-in-hint')}</p>
              <button type="button" className="primary" onClick={start}>
                {tt('connect.sign-in')}
              </button>
            </>
          )}
        </>
      )}
    </main>
  );
}

type ConsentProps = { request: Request; state: State; user: User; signIn: () => void };

function Consent({ request, state, user, signIn }: ConsentProps) {
  const { tt, number } = useText();
  // Nothing is chosen in advance.
  const [songs, setSongs] = useState<string[]>([]);
  const [drafts, setDrafts] = useState(false);
  const [speech, setSpeech] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const api = useMemo(() => assistantApi(user.id), [user.id]);

  async function answer(allowed: boolean) {
    if (busy) return;
    if (allowed && !songs.length) return setMessage(tt('connect.choose'));
    setBusy(true);
    setMessage('');
    try {
      const scope = drafts ? `${READ} ${DRAFT}` : READ;
      const { url } = await api.answer(request.query, allowed ? scope : undefined);
      // The assistant gets its code only after the choice is stored.
      if (allowed)
        await api.connect({ client: request.client, songs, drafts, speech: drafts && speech });
      window.location.assign(url);
    } catch (error) {
      const reason = error instanceof SyncError ? error.reason : 'waiting';
      setMessage(tt(reason === 'rejected' ? 'connect.invalid' : reason));
      setBusy(false);
    }
  }
  const toggle = (id: string) =>
    setSongs((current) =>
      current.includes(id) ? current.filter((song) => song !== id) : [...current, id],
    );

  return (
    <form
      aria-busy={busy}
      onSubmit={(event) => {
        event.preventDefault();
        void answer(true);
      }}
    >
      <div className="share-row">
        <span>{tt('connect.account', user.email)}</span>
        <button type="button" onClick={signIn}>
          {tt('connect.switch')}
        </button>
      </div>
      {state.songs.length ? (
        <>
          <fieldset>
            <legend>{tt('connect.songs')}</legend>
            {state.songs.map(({ id, title }) => (
              <label key={id} className="choice">
                <input type="checkbox" checked={songs.includes(id)} onChange={() => toggle(id)} />
                {title}
              </label>
            ))}
          </fieldset>
          <p>{tt('connect.reads')}</p>
          <p>{tt('connect.hidden')}</p>
          <p className="shared-warning">{tt('connect.provider')}</p>
          {request.canDraft && (
            <div>
              <label className="choice">
                <input
                  type="checkbox"
                  checked={drafts}
                  aria-describedby="drafts-hint"
                  onChange={(event) => setDrafts(event.target.checked)}
                />
                {tt('connect.drafts')}
              </label>
              <p id="drafts-hint">{tt('connect.drafts-hint')}</p>
              <label className="choice">
                <input
                  type="checkbox"
                  checked={drafts && speech}
                  disabled={!drafts}
                  aria-describedby="speech-hint"
                  onChange={(event) => setSpeech(event.target.checked)}
                />
                {tt('connect.speech')}
              </label>
              <p id="speech-hint">{tt('connect.speech-hint', number(MAX_SPEECH_CHARACTERS))}</p>
            </div>
          )}
          <p>{tt('connect.ends')}</p>
        </>
      ) : (
        <p>{tt('connect.none')}</p>
      )}
      <p>{tt('connect.return', request.returnsTo)}</p>
      <p role="alert">{message}</p>
      <div className="share-row">
        {state.songs.length > 0 && (
          <button type="submit" className="primary">
            {tt('connect.allow')}
          </button>
        )}
        <button type="button" onClick={() => void answer(false)}>
          {tt('connect.cancel')}
        </button>
      </div>
    </form>
  );
}
