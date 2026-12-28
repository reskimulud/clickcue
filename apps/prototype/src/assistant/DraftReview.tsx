import { useCallback, useEffect, useRef, useState } from 'react';
import { assistantApi, type AssistantApi, type WaitingDraft } from '../assistantApi';
import { cloudApi, SyncError, type Failure } from '../cloudApi';
import { replaceSong, reviewDrafts, type Device, type Review } from '../draftReview';
import type { Loaded } from '../songContent';
import { savedSong, saveSong } from '../studioStorage';
import { browserStore } from '../syncStore';
import PageHeader from './PageHeader';
import { signedInUser } from './session';
import SongDiff from './SongDiff';
import { useText, type Text } from './useText';

type Ready = { device: Device; api: AssistantApi; found: Awaited<ReturnType<typeof reviewDrafts>> };
type Message = Parameters<Text>[0];

const reason = (error: unknown): Failure => (error instanceof SyncError ? error.reason : 'waiting');

async function load(): Promise<Ready> {
  const user = await signedInUser();
  if (!user) throw new SyncError('signed-out');
  const options = { account: user.id, api: cloudApi(user.id), store: browserStore() };
  const device = { options, saved: savedSong, save: saveSong };
  const api = assistantApi(user.id);
  return { device, api, found: await reviewDrafts(device, api) };
}

/** The drafts for the song that is open in Studio. Only its buttons change anything. */
export default function DraftReview() {
  const { tt } = useText();
  const heading = useRef<HTMLHeadingElement>(null);
  const [ready, setReady] = useState<Ready>();
  const [failure, setFailure] = useState<Failure>();
  const [message, setMessage] = useState<Message>();
  const [accepted, setAccepted] = useState<{ before: Loaded; after: Loaded }>();
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(
    () =>
      load().then(
        (next) => {
          setReady(next);
          setFailure(undefined);
        },
        (error: unknown) => setFailure(reason(error)),
      ),
    [],
  );
  useEffect(() => void refresh(), [refresh]);

  async function act(task: () => Promise<Message>) {
    if (busy) return;
    setBusy(true);
    setMessage(await task().catch(reason));
    await refresh();
    setBusy(false);
    // The button that had focus is gone.
    heading.current?.focus();
  }
  const accept = ({ device, api, found }: Ready, { draft, after }: Review) =>
    act(async () => {
      const { before, project } = found!;
      const status = await replaceSong(device, before, after!);
      if (status === 'changed') return 'review.changed';
      setAccepted({ before, after: after! });
      // Without a connection the draft stays listed, but it no longer fits.
      await api.answerDraft(project, draft.id).catch(() => undefined);
      if (status === 'conflict') return 'review.conflict';
      return status === 'synced' ? 'review.accepted' : 'review.accepted-offline';
    });
  const reject = ({ api, found }: Ready, draft: WaitingDraft) =>
    act(async () => {
      await api.answerDraft(found!.project, draft.id);
      return 'review.rejected';
    });
  const undo = (device: Device, { before, after }: { before: Loaded; after: Loaded }) =>
    act(async () => {
      const status = await replaceSong(device, after, before);
      setAccepted(undefined);
      return status === 'changed' ? 'review.changed' : 'review.undone';
    });

  const found = ready?.found;
  return (
    <main className="shared-page" aria-busy={busy}>
      <PageHeader />
      <h1 ref={heading} tabIndex={-1}>
        {tt('review.title', found?.before.project.song.title ?? '…')}
      </h1>
      <p role="status">{message && tt(message)}</p>
      {ready && accepted && (
        <div className="share-row">
          <button type="button" onClick={() => void undo(ready.device, accepted)}>
            {tt('review.undo')}
          </button>
          <a href="/studio">{tt('studio')}</a>
        </div>
      )}
      {failure && (
        <div role="alert">
          <p>{tt(failure)}</p>
          <button type="button" onClick={() => void refresh()}>
            {tt('retry')}
          </button>
        </div>
      )}
      {!ready && !failure && <p role="status">{tt('loading')}</p>}
      {ready && !found && <p>{tt('review.no-song')}</p>}
      {found && <p>{tt(found.reviews.length ? 'review.intro' : 'review.none')}</p>}
      {found?.reviews.map((review) => (
        <DraftCard
          key={review.draft.id}
          review={review}
          before={found.before}
          accept={() => void accept(ready!, review)}
          reject={() => void reject(ready!, review.draft)}
        />
      ))}
    </main>
  );
}

type CardProps = { review: Review; before: Loaded; accept: () => void; reject: () => void };

function DraftCard({ review: { draft, status, after }, before, accept, reject }: CardProps) {
  const { tt, date } = useText();
  const title = `draft-${draft.id}`;
  const app = tt('app', draft.name, new URL(draft.client).host);
  return (
    <section className="shared-warning card" aria-labelledby={title}>
      <h2 id={title}>{tt('review.from', app, date(draft.createdAt))}</h2>
      {after ? (
        <SongDiff before={before.project.song} after={after.project.song} />
      ) : (
        <p>{tt(status === 'update' ? 'review.update' : 'review.outdated')}</p>
      )}
      <div className="share-row">
        {after && (
          <button type="button" className="primary" onClick={accept}>
            {tt('review.accept')}
          </button>
        )}
        <button type="button" onClick={reject}>
          {tt(status === 'outdated' ? 'review.remove' : 'review.reject')}
        </button>
      </div>
    </section>
  );
}
