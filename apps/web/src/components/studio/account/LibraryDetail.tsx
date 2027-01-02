import type { Locale } from '@/lib/i18n';
import { formatDateTime } from '@/lib/format';
import type { SyncStatus } from '@/lib/songSync';
import { useId, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Translate } from '../types';

type Props = {
  heading: string;
  title: string;
  tt: Translate;
  sheet?: boolean;
  busy?: boolean;
  back: () => void;
  children: ReactNode;
};

export default function LibraryDetail({ heading, title, tt, sheet, busy, back, children }: Props) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const account = dialog.closest('.account-page');
    const opener = document.activeElement;
    return () => {
      dialog.close();
      // A resize may have moved the row, or a sync change may have removed its action.
      const target =
        opener instanceof HTMLButtonElement && opener.isConnected
          ? opener
          : account?.querySelector<HTMLButtonElement>('.song-sync [data-sync-trigger]');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    };
  }, []);
  // Open after AccountPage has shown its own modal, including direct Studio entries.
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('[data-cancel]')?.focus();
  }, [heading]);

  return (
    <dialog
      ref={ref}
      className={'library-detail' + (sheet ? ' sync-sheet' : '')}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) back();
      }}
    >
      <header>
        <button type="button" className="btn subtle" disabled={busy} onClick={back}>
          <span aria-hidden="true">{sheet ? '×' : '←'}</span>
          {tt(sheet ? 'commands.close' : 'cloud.back')}
        </button>
        <h2 id={id}>{heading}</h2>
      </header>
      <div className="detail-body">
        <strong>{title}</strong>
        {children}
      </div>
    </dialog>
  );
}

export function Saved({ time, locale, tt }: { time: string; locale: Locale; tt: Translate }) {
  if (!time) return null;
  const date = new Date(time);
  if (!Number.isFinite(date.getTime())) return null;
  return (
    <time dateTime={date.toISOString()} title={formatDateTime(date, locale, true)}>
      {tt('cloud.saved', formatDateTime(date, locale))}
    </time>
  );
}

export function CloudError({ error, tt }: { error: SyncStatus; tt: Translate }) {
  return <p role="alert">{tt(error === 'waiting' ? 'cloud.unavailable' : 'sync.' + error)}</p>;
}
