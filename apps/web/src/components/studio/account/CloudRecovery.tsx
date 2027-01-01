import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CloudProject, History } from '@/lib/cloudApi';
import type { Selection } from '@/lib/cloudLibrary';
import { failure, type SyncStatus } from '@/lib/songSync';
import type { LibraryProps } from './CloudPanel';
import LibraryDetail, { CloudError, Saved } from './LibraryDetail';

export type Review = 'history' | 'conflict' | 'update' | CloudProject;
type Props = LibraryProps & { review: Review; dismiss: () => void };

function Confirm({
  selection,
  back,
  tt,
  openCloud,
  backup,
  notify,
  sync,
  close,
  locale,
}: LibraryProps & { selection: Selection; back: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SyncStatus>();
  const request = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    return () => request.current?.abort();
  }, []);
  const { choice, project, revision } = selection;
  async function apply() {
    if (busy || !openCloud) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      await sync.recover(selection, controller.signal, openCloud);
      if (!controller.signal.aborted) {
        close();
        notify(tt(choice === 'mine' ? 'notify.kept-version' : 'notify.project-opened'));
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      setBusy(false);
      setError(failure(e));
    }
  }
  const time = revision?.createdAt ?? project.updatedAt;
  return (
    <>
      <Saved time={time} locale={locale} tt={tt} />
      <p>{tt('cloud.info.' + choice)}</p>
      {choice !== 'mine' && (
        <button type="button" className="btn subtle" onClick={backup}>
          {tt('account.backup')}
        </button>
      )}
      {error && <CloudError error={error} tt={tt} />}
      {busy && <p role="status">{tt('cloud.loading')}</p>}
      <div className="library-actions">
        <button type="button" className="btn subtle" data-cancel onClick={back}>
          {tt('account.cancel')}
        </button>
        {!error && (
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => void apply()}
          >
            {tt(choice === 'history' ? 'cloud.historyCopy' : 'cloud.' + choice)}
          </button>
        )}
      </div>
    </>
  );
}

export default function CloudRecovery(props: Props) {
  const { review, dismiss, sync, locale, title, tt } = props;
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState<SyncStatus>();
  const [selection, select] = useState<Selection | undefined>(() =>
    typeof review === 'object' ? { choice: 'open', project: review } : undefined,
  );
  const opener = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (typeof review === 'object') return;
    let active = true;
    void sync.history().then(
      (details) => {
        if (active) setHistory(details);
      },
      (e) => {
        if (active) setError(failure(e));
      },
    );
    return () => {
      active = false;
    };
  }, [sync, review]);

  useLayoutEffect(() => {
    if (!selection) opener.current?.focus();
  }, [selection]);

  function back() {
    if (selection && selection.choice !== 'open') select(undefined);
    else dismiss();
  }
  function choose(button: HTMLButtonElement, next: Selection) {
    opener.current = button;
    select(next);
  }
  const choices: Selection['choice'][] =
    review === 'conflict' ? ['mine', 'theirs', 'both'] : ['update'];
  const project = selection?.project ?? history;
  const heading = selection
    ? selection.choice === 'history'
      ? 'cloud.historyCopy'
      : 'cloud.' + selection.choice
    : review === 'history'
      ? 'cloud.history'
      : 'cloud.review';
  return (
    <LibraryDetail
      heading={tt(heading)}
      title={project ? project.title || tt('sync.untitled') : title}
      tt={tt}
      back={back}
    >
      {error ? (
        <CloudError error={error} tt={tt} />
      ) : history ? (
        <div hidden={!!selection}>
          {review === 'history' ? (
            <ul className="revision-list">
              {history.revisions.map((row, index) => (
                <li key={row.id}>
                  <div id={'revision-' + index}>
                    <strong>
                      {tt(
                        row.id === history.head
                          ? 'cloud.latest'
                          : row.conflict
                            ? 'cloud.alternate'
                            : 'cloud.previous',
                      )}
                    </strong>
                    <Saved time={row.createdAt} locale={locale} tt={tt} />
                  </div>
                  <button
                    type="button"
                    className="btn subtle"
                    aria-describedby={'revision-' + index}
                    onClick={(event) =>
                      choose(event.currentTarget, {
                        choice: 'history',
                        project: history,
                        revision: row,
                      })
                    }
                  >
                    {tt('cloud.historyCopy')}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <Saved time={history.updatedAt} locale={locale} tt={tt} />
              {choices.map((choice) => (
                <div className="review-option" key={choice}>
                  <p>{tt('cloud.info.' + choice)}</p>
                  <button
                    type="button"
                    className="btn subtle"
                    onClick={(event) => choose(event.currentTarget, { choice, project: history })}
                  >
                    {tt('cloud.' + choice)}
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      ) : (
        !selection && <p role="status">{tt('cloud.loading')}</p>
      )}
      {selection && <Confirm {...props} selection={selection} back={back} />}
    </LibraryDetail>
  );
}
