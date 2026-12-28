import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SyncError, type CloudApi, type CloudShare, type Failure } from '../cloudApi';
import { prepareShare, SHARE_DAYS, shareLink } from '../sharing';
import type { SongSync } from '../songSync';
import SongSummary from './SongSummary';
import { useText } from './useText';

type Prepared = Awaited<ReturnType<typeof prepareShare>>;
type Props = { sync: SongSync; api: CloudApi; close: () => void };

const reason = (error: unknown): Failure => (error instanceof SyncError ? error.reason : 'waiting');

/** The owner's view: see what a link shows, create one and revoke it. */
export default function ShareDialog({ sync, api, close }: Props) {
  const { tt, date } = useText();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState<Prepared>();
  const [shares, setShares] = useState<CloudShare[]>([]);
  const [days, setDays] = useState<number>(30);
  const [link, setLink] = useState({ id: '', url: '' });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    let open = true;
    void prepareShare(sync, api)
      .catch((error: unknown): Prepared => ({ status: reason(error) }))
      .then((next) => {
        if (!open) return;
        setReady(next);
        setShares(next.shares ?? []);
      });
    return () => {
      open = false;
    };
  }, [sync, api]);
  useEffect(() => field.current?.select(), [link]);

  async function act(task: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      setMessage(await task());
    } catch (error) {
      const full = error instanceof SyncError && error.code === 'TOO_MANY_LINKS';
      setMessage(tt(full ? 'share.too-many' : `share.${reason(error)}`));
    }
    setBusy(false);
  }
  const create = (project: string, revision: string) =>
    act(async () => {
      const { code, ...share } = await api.share(project, revision, days);
      setShares((current) => [share, ...current]);
      setLink({ id: share.id, url: shareLink(window.location.origin, code) });
      return tt('share.once');
    });
  const copy = () =>
    act(() =>
      navigator.clipboard.writeText(link.url).then(
        () => tt('share.copied'),
        () => tt('share.copy-failed'),
      ),
    );
  const revoke = (project: string, share: string) =>
    act(async () => {
      await api.revoke(project, share);
      setShares((current) => current.filter(({ id }) => id !== share));
      // Another new link stays, because it cannot be shown again.
      setLink((current) => (current.id === share ? { id: '', url: '' } : current));
      // The button that had focus is gone.
      heading.current?.focus();
      return tt('share.revoked');
    });

  return (
    <dialog
      ref={dialog}
      className="share-dialog"
      aria-labelledby="share-title"
      aria-busy={busy}
      onCancel={close}
    >
      <header>
        <h2 id="share-title" ref={heading} tabIndex={-1}>
          {tt('share.title')}
        </h2>
        <button type="button" onClick={close}>
          {tt('share.close')}
        </button>
      </header>
      {!ready && <p role="status">{tt('share.loading')}</p>}
      {ready && !ready.content && <p role="alert">{tt(`share.${ready.status}`)}</p>}
      {ready?.content && (
        <>
          <p>{tt('share.intro')}</p>
          <p>{tt('share.fixed')}</p>
          <section className="share-preview" aria-labelledby="share-preview" tabIndex={0}>
            <h3 id="share-preview">{tt('share.preview')}</h3>
            <p>
              <strong>{ready.content.song.title}</strong>
            </p>
            <SongSummary content={ready.content} tt={tt} />
          </section>
          <div className="share-row">
            <label>
              {tt('share.days')}{' '}
              <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
                {SHARE_DAYS.map((choice) => (
                  <option key={choice} value={choice}>
                    {tt('share.day-count', choice)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="primary"
              onClick={() => void create(ready.project, ready.revision)}
            >
              {tt('share.create')}
            </button>
          </div>
          {link.url && (
            <div className="share-row">
              <input ref={field} readOnly value={link.url} aria-label={tt('share.link')} />
              <button type="button" onClick={() => void copy()}>
                {tt('share.copy')}
              </button>
            </div>
          )}
          <p role="status">{message}</p>
          {shares.length > 0 && (
            <>
              <h3>{tt('share.active')}</h3>
              <ul className="share-links">
                {shares.map(({ id, createdAt, expiresAt }) => (
                  <li key={id}>
                    {tt('share.dates', date(createdAt), date(expiresAt))}
                    <button
                      type="button"
                      aria-label={tt('share.revoke-label', date(createdAt))}
                      onClick={() => void revoke(ready.project, id)}
                    >
                      {tt('share.revoke')}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p>{tt('share.limits')}</p>
        </>
      )}
    </dialog>
  );
}
