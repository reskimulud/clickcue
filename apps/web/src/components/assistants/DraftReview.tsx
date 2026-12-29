import { useEffect, useRef, useState } from 'react';
import { reviewDrafts, type Review } from '@/lib/draftReview';
import { LinkChanged } from '@/lib/syncStore';
import { ProjectChanged } from '@/lib/storage';
import type { Locale } from '@/lib/i18n';
import type { StudioProject } from '../studio/hooks/useProject';
import type { Translate } from '../studio/types';
import SongDiff from './SongDiff';

type Props = { state: StudioProject; owner: string; locale: Locale; tt: Translate };

export default function DraftReview({ state, owner, locale, tt }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const active = useRef<AbortController | null>(null);
  const [rows, setRows] = useState<Review[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => () => active.current?.abort(), []);

  async function act(row?: Review, accept = false) {
    if (busy) return;
    if (!row) {
      active.current?.abort();
      active.current = new AbortController();
    }
    const controller = active.current;
    if (!controller) return;
    const { signal } = controller;
    setBusy(true);
    setMessage('');
    if (!dialog.current?.open) dialog.current?.showModal();
    try {
      if (!row) {
        setRows([]);
        const found = await reviewDrafts(
          state.sync!.draftContext(owner),
          signal,
          state.previewDraft,
        );
        if (signal.aborted) return;
        setRows(found);
        if (!found.length) setMessage('empty');
      } else if (accept && row.status === 'ready') {
        await row.accept(state.acceptDraft);
        setRows([]);
        setMessage('accepted');
      } else {
        await row.reject();
        setRows(rows.filter((item) => item.id !== row.id));
        setMessage('rejected');
      }
    } catch (error) {
      if (signal.aborted) return;
      const changed = error instanceof LinkChanged || error instanceof ProjectChanged;
      if (changed) setRows([]);
      setMessage(changed ? 'changed' : 'failed');
    } finally {
      if (!signal.aborted) {
        setBusy(false);
        heading.current?.focus();
      }
    }
  }

  return (
    <>
      <button
        className="btn subtle"
        type="button"
        aria-haspopup="dialog"
        onClick={() => void act()}
      >
        {tt('draft.open')}
      </button>
      <dialog
        className="account-dialog draft-dialog"
        aria-labelledby="draft-heading"
        ref={dialog}
        onClose={() => {
          active.current?.abort();
          setBusy(false);
          setRows([]);
        }}
      >
        <header>
          <h2 id="draft-heading" tabIndex={-1} ref={heading}>
            {tt('draft.title')}
          </h2>
          <button
            type="button"
            className="account-close"
            aria-label={tt('draft.close')}
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        <strong dir="auto">{state.project.song.title || tt('sync.untitled')}</strong>
        <p className="draft-help">{tt('draft.help')}</p>
        <div role="status" className="account-status">
          {busy ? tt('account.busy') : message && tt('draft.' + message)}
        </div>
        {rows.map((row) => (
          <article key={row.id} className="draft-card">
            <h3>
              <bdi>{row.name || row.host}</bdi>
            </h3>
            <bdi className="draft-host">{row.host}</bdi>
            <p className="draft-meta">
              {tt('draft.version', row.version.slice(0, 8))} ·{' '}
              {tt(
                'draft.expires',
                new Date(row.expires).toLocaleString(locale, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              )}
            </p>
            {row.status === 'ready' ? (
              <SongDiff row={row} audio={state.audioMap} tt={tt} />
            ) : (
              <p className="draft-warning">{tt('draft.' + row.status)}</p>
            )}
            <div className="draft-actions">
              <button
                type="button"
                className="btn subtle danger"
                disabled={busy}
                onClick={() => void act(row)}
              >
                {tt('draft.reject')}
              </button>
              {row.status === 'ready' && (
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy}
                  onClick={() => void act(row, true)}
                >
                  {tt('draft.accept')}
                </button>
              )}
            </div>
          </article>
        ))}
        <button type="button" className="btn subtle" disabled={busy} onClick={() => void act()}>
          {tt('draft.refresh')}
        </button>
      </dialog>
    </>
  );
}
