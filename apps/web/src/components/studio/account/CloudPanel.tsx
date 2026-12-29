import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CloudProject, History } from '@/lib/cloudApi';
import type { Selection } from '@/lib/cloudLibrary';
import type { Locale } from '@/lib/i18n';
import { failure, type Loaded, type SyncStatus } from '@/lib/songSync';
import { SONG_SCHEMA } from '@/lib/songPayload';
import type { StudioSync } from '@/lib/studioSync';
import type { Translate } from '../types';

export type CloudActions = {
  backup: () => void;
  openCloud?: (song: Loaded) => void;
  close: () => void;
  locale: Locale;
};
type Props = CloudActions & {
  current: string;
  sync: StudioSync;
  status: SyncStatus;
  tt: Translate;
};
type View = 'songs' | 'history' | 'prompt';

function Saved({ time, locale, tt }: { time: string; locale: Locale; tt: Translate }) {
  const date = new Date(time);
  if (!Number.isFinite(date.getTime())) return null;
  const saved = date.toLocaleString(locale === 'id' ? 'id-ID' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  });
  return <time dateTime={date.toISOString()}>{tt('cloud.saved', saved)}</time>;
}

function Versions({
  sync,
  view,
  tt,
  locale,
  current,
  status,
  select,
}: Props & { view: View; select: (s: Selection) => void }) {
  const [songs, setSongs] = useState<CloudProject[]>();
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const fetch = async () => {
      if (view === 'songs') {
        const list = await sync.list();
        if (active) setSongs(list);
      } else {
        const details = await sync.history();
        if (active) setHistory(details);
      }
    };
    void fetch().catch((e) => {
      if (active) setError(failure(e));
    });
    return () => {
      active = false;
    };
  }, [sync, view]);

  if (error)
    return <p role="alert">{tt(error === 'waiting' ? 'cloud.unavailable' : 'sync.' + error)}</p>;
  if (songs)
    return songs.length ? (
      <ul>
        {songs.map((project) => (
          <li key={project.id}>
            <span>
              <strong>{project.title || tt('sync.untitled')}</strong>
              <Saved time={project.updatedAt} locale={locale} tt={tt} />
            </span>
            {project.schema !== SONG_SCHEMA ? (
              <small>{tt('sync.outdated')}</small>
            ) : current === project.localId && status !== 'off' ? (
              <small>{tt('cloud.current')}</small>
            ) : (
              <button
                type="button"
                className="btn subtle"
                onClick={() => select({ choice: 'open', project })}
              >
                {tt('cloud.open')}
              </button>
            )}
          </li>
        ))}
      </ul>
    ) : (
      <p>{tt('cloud.empty')}</p>
    );
  if (!history) return <p role="status">{tt('cloud.loading')}</p>;
  if (view === 'history')
    return (
      <ul>
        {history.revisions.map((row) => (
          <li key={row.id}>
            <span>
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
            </span>
            <button
              type="button"
              className="btn subtle"
              onClick={() => select({ choice: 'history', project: history, revision: row })}
            >
              {tt('cloud.historyCopy')}
            </button>
          </li>
        ))}
      </ul>
    );
  const choices: Selection['choice'][] =
    status === 'conflict' ? ['mine', 'theirs', 'both'] : ['update'];
  return (
    <>
      <strong>{history.title || tt('sync.untitled')}</strong>
      <Saved time={history.updatedAt} locale={locale} tt={tt} />
      <div>
        {choices.map((choice) => (
          <button
            key={choice}
            type="button"
            className="btn subtle"
            onClick={() => select({ choice, project: history })}
          >
            {tt('cloud.' + choice)}
          </button>
        ))}
      </div>
    </>
  );
}

function Confirm({
  selection,
  back,
  tt,
  openCloud,
  backup,
  sync,
  close,
  locale,
}: Props & { selection: Selection; back: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    cancel.current?.focus();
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
      if (!controller.signal.aborted) close();
    } catch (e) {
      if (controller.signal.aborted) return;
      setBusy(false);
      setError(failure(e));
    }
  }
  const time = revision?.createdAt ?? project.updatedAt;
  return (
    <>
      <strong>{project.title || tt('sync.untitled')}</strong>
      <Saved time={time} locale={locale} tt={tt} />
      <p>{tt('cloud.info.' + choice)}</p>
      {choice !== 'mine' && (
        <button type="button" className="btn subtle" onClick={backup}>
          {tt('account.backup')}
        </button>
      )}
      {error && (
        <p role="alert">{tt(error === 'waiting' ? 'cloud.unavailable' : 'sync.' + error)}</p>
      )}
      <div>
        <button type="button" className="btn subtle" ref={cancel} onClick={back}>
          {tt('account.cancel')}
        </button>
        {!error && (
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => void apply()}
          >
            {tt(
              busy
                ? 'cloud.loading'
                : choice === 'history'
                  ? 'cloud.historyCopy'
                  : 'cloud.' + choice,
            )}
          </button>
        )}
      </div>
    </>
  );
}

export default function CloudPanel(props: Props) {
  const { status, tt, openCloud } = props;
  const [view, setView] = useState<View>();
  const [selection, select] = useState<Selection>();
  const prompt = status === 'conflict' || status === 'update';
  const active = view ?? (prompt ? 'prompt' : undefined);
  if (!openCloud) return prompt ? <p>{tt('cloud.wait')}</p> : null;
  return (
    <section className="cloud-library" aria-label={tt('cloud.songs')}>
      {selection ? (
        <Confirm {...props} selection={selection} back={() => select(undefined)} />
      ) : (
        <>
          <div>
            <button
              type="button"
              className="btn subtle"
              aria-expanded={view === 'songs'}
              onClick={() => setView(view === 'songs' ? undefined : 'songs')}
            >
              {tt('cloud.songs')}
            </button>
            {(prompt || status === 'synced' || view === 'history') && (
              <button
                type="button"
                className="btn subtle"
                aria-expanded={view === 'history'}
                onClick={() => setView(view === 'history' ? undefined : 'history')}
              >
                {tt('cloud.history')}
              </button>
            )}
          </div>
          {active && <Versions key={active + status} {...props} view={active} select={select} />}
        </>
      )}
    </section>
  );
}
