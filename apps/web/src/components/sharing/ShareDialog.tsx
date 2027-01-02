import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SyncError, type CloudShare } from '@/lib/cloudApi';
import { shareDays, shareLink } from '@/lib/sharing';
import { failure } from '@/lib/songSync';
import type { StudioSync } from '@/lib/studioSync';
import SongSummary from './SongSummary';
import { useText } from '@/components/hooks/useText';
import './dialog.css';

type Preview = Awaited<ReturnType<StudioSync['preview']>>;

function reason(error: unknown) {
  if (error instanceof SyncError && error.code === 'TOO_MANY_LINKS') return 'share.too-many';
  return failure(error) === 'storage' ? 'sync.storage' : 'share.' + failure(error);
}

export default function ShareButton({ sync }: { sync: StudioSync }) {
  const { tt } = useText();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn subtle"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {tt('share.title')}
      </button>
      {open &&
        createPortal(<ShareDialog sync={sync} close={() => setOpen(false)} />, document.body)}
    </>
  );
}

function ShareDialog({ sync, close }: { sync: StudioSync; close: () => void }) {
  const { tt, date, fullDate } = useText();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState<Preview>();
  const [links, setLinks] = useState<CloudShare[]>([]);
  const [days, setDays] = useState(30);
  const [link, setLink] = useState<{ id: string; url: string }>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function prepare() {
      // Defer until the dialog has mounted, including development Strict Mode.
      await Promise.resolve();
      if (signal.aborted) return;
      try {
        const result = await sync.preview(signal);
        if (signal.aborted) return;
        setReady(result);
        setLinks(result.shares);
        if (!result.content)
          setNotice(result.status === 'conflict' ? 'share.conflict' : 'sync.' + result.status);
      } catch (error) {
        if (!signal.aborted) setNotice(reason(error));
      }
    }
    void prepare();
    return () => controller.abort();
  }, [sync]);

  useEffect(() => field.current?.select(), [link]);

  async function act(task: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      setNotice(await task());
    } catch (error) {
      setNotice(reason(error));
    } finally {
      setBusy(false);
    }
  }

  function create() {
    if (!ready?.create) return;
    const issue = ready.create;
    void act(async () => {
      const { code, ...entry } = await issue(days);
      setLinks((rows) => [entry, ...rows]);
      setLink({ id: entry.id, url: shareLink(location.origin, code) });
      return 'share.once';
    });
  }
  function copy() {
    if (!link) return;
    void act(async () => {
      try {
        await navigator.clipboard.writeText(link.url);
        return 'share.copied';
      } catch {
        field.current?.select();
        return 'share.copy-failed';
      }
    });
  }
  function revoke(id: string) {
    if (!ready) return;
    void act(async () => {
      await ready.revoke(id);
      setLinks((rows) => rows.filter((row) => row.id !== id));
      setLink((current) => (current?.id === id ? undefined : current));
      heading.current?.focus();
      return 'share.revoked';
    });
  }
  return (
    <dialog
      className="snapshot-dialog"
      ref={dialog}
      aria-labelledby="snapshot-title"
      aria-busy={busy}
      onClose={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2 id="snapshot-title" tabIndex={-1} ref={heading}>
          {tt('share.title')}
        </h2>
        <button type="button" className="btn subtle" onClick={close}>
          {tt('share.close')}
        </button>
      </header>
      {ready?.content && (
        <>
          <p>
            {tt('share.intro')} {tt('share.fixed')}
          </p>
          <section className="snapshot-preview" aria-labelledby="snapshot-preview" tabIndex={0}>
            <h3 className="eyebrow" id="snapshot-preview">
              {tt('share.preview')}
            </h3>
            <strong>{ready.content.song.title || tt('sync.untitled')}</strong>
            <SongSummary content={ready.content} tt={tt} />
          </section>
          <p>{tt('share.limits')}</p>
          <div className="snapshot-row">
            <label>
              {tt('share.days')}{' '}
              <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {shareDays.map((d) => (
                  <option key={d} value={d}>
                    {tt('share.day-count', d)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn primary" disabled={busy} onClick={create}>
              {tt('share.create')}
            </button>
          </div>
          {link && (
            <div className="snapshot-row">
              <input
                readOnly
                ref={field}
                aria-label={tt('share.link')}
                value={link.url}
                onFocus={(e) => e.target.select()}
              />
              <button type="button" className="btn subtle" onClick={copy} disabled={busy}>
                {tt('share.copy')}
              </button>
            </div>
          )}
        </>
      )}
      <p role="status">{notice ? tt(notice) : !ready ? tt('share.loading') : null}</p>
      {links.length > 0 && (
        <>
          <h3>{tt('share.active')}</h3>
          <ul className="snapshot-links">
            {links.map(({ id, createdAt, expiresAt }) => (
              <li key={id}>
                <span title={tt('share.dates', fullDate(createdAt), fullDate(expiresAt))}>
                  {tt('share.dates', date(createdAt), date(expiresAt))}
                </span>
                <button
                  type="button"
                  className="btn danger"
                  disabled={busy}
                  aria-label={tt('share.revoke-label', date(createdAt))}
                  onClick={() => revoke(id)}
                >
                  {tt('share.revoke')}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </dialog>
  );
}
