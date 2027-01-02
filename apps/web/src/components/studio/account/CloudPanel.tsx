import { useEffect, useState } from 'react';
import type { CloudProject } from '@/lib/cloudApi';
import type { Locale } from '@/lib/i18n';
import { failure, type Loaded, type SyncStatus } from '@/lib/songSync';
import { SONG_SCHEMA } from '@/lib/songPayload';
import type { StudioSync } from '@/lib/studioSync';
import { UiIcon } from '../StudioIcons';
import type { Notify, Translate } from '../types';
import CloudRecovery, { type Review } from './CloudRecovery';
import { CloudError, Saved } from './LibraryDetail';
import SyncPanel from './SyncPanel';

export type CloudActions = {
  notify: Notify;
  backup: () => void;
  openCloud?: (song: Loaded) => void;
  close: () => void;
  locale: Locale;
};
export type LibraryProps = CloudActions & {
  current: string;
  title: string;
  sync: StudioSync;
  status: SyncStatus;
  tt: Translate;
};

function Songs({
  sync,
  status,
  current,
  locale,
  tt,
  open,
}: LibraryProps & { open: (song: CloudProject) => void }) {
  const [songs, setSongs] = useState<CloudProject[]>();
  const [error, setError] = useState<SyncStatus>();
  // Refresh a successful snapshot after a sync or removal. Never retry a failed list automatically.
  const [previous, setPrevious] = useState(status);
  if (previous !== status) {
    setPrevious(status);
    if (songs && ['synced', 'off', 'removed', 'update', 'conflict'].includes(status))
      setSongs(undefined);
  }
  useEffect(() => {
    if (songs || error) return;
    let active = true;
    void sync.list().then(
      (list) => {
        if (active) setSongs(list);
      },
      (e) => {
        if (active) setError(failure(e));
      },
    );
    return () => {
      active = false;
    };
  }, [sync, songs, error]);

  return (
    <section className="cloud-library" aria-label={tt('cloud.songs')}>
      <h2>
        {tt('cloud.songs')}{' '}
        {songs && <span className="count-badge cloud-count">{songs.length}</span>}
      </h2>
      {error ? (
        <CloudError error={error} tt={tt} />
      ) : !songs ? (
        <p role="status">{tt('cloud.loading')}</p>
      ) : !songs.length ? (
        <p role="status">{tt('cloud.empty')}</p>
      ) : (
        <table aria-label={tt('cloud.songs')}>
          <thead>
            <tr>
              <th scope="col">{tt('project.title-label')}</th>
              <th scope="col">{tt('cloud.lastSaved')}</th>
              <th scope="col">{tt('cloud.action')}</th>
            </tr>
          </thead>
          <tbody>
            {songs.map((project, index) => (
              <tr key={project.id}>
                <th scope="row" id={'song-' + index}>
                  <span className="cloud-song-name">
                    <UiIcon name="waveform" size={16} />
                    <span title={project.title || tt('sync.untitled')}>
                      {project.title || tt('sync.untitled')}
                    </span>
                  </span>
                </th>
                <td id={'saved-' + index}>
                  <Saved time={project.updatedAt} locale={locale} tt={tt} />
                </td>
                <td>
                  {project.schema !== SONG_SCHEMA ? (
                    <small>{tt('sync.outdated')}</small>
                  ) : current === project.localId && status !== 'off' ? (
                    <span className="current-song">{tt('cloud.current')}</span>
                  ) : (
                    <button
                      type="button"
                      className="btn subtle"
                      aria-haspopup="dialog"
                      aria-describedby={`song-${index} saved-${index} position-${index}`}
                      onClick={() => open(project)}
                    >
                      <UiIcon name="external" size={16} />
                      {tt('cloud.open')}
                      <span hidden id={'position-' + index}>
                        {index + 1} / {songs.length}
                      </span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export type Detail = 'sync' | 'history';
export function hasVersionHistory(status: SyncStatus) {
  return status === 'synced' || status === 'update' || status === 'conflict';
}

export default function CloudPanel(props: LibraryProps & { detail?: Detail }) {
  const { status, tt, openCloud } = props;
  const [review, setReview] = useState<Review | undefined>(
    props.detail === 'history' && openCloud && hasVersionHistory(status) ? 'history' : undefined,
  );
  const prompt = status === 'conflict' || status === 'update';
  return (
    <>
      <SyncPanel {...props} initiallyOpen={props.detail === 'sync'}>
        {openCloud && prompt && (
          <button
            type="button"
            className="btn primary"
            aria-haspopup="dialog"
            onClick={() => setReview(status)}
          >
            <UiIcon name="swap" size={18} />
            {tt('cloud.review')}
          </button>
        )}
        {openCloud && hasVersionHistory(status) && (
          <button
            type="button"
            className="btn subtle"
            aria-haspopup="dialog"
            onClick={() => setReview('history')}
          >
            <UiIcon name="stopwatch" size={18} />
            {tt('cloud.history')}
          </button>
        )}
      </SyncPanel>
      {!openCloud ? (
        prompt && <p>{tt('cloud.wait')}</p>
      ) : (
        <>
          <Songs {...props} open={setReview} />
          {review && (
            <CloudRecovery {...props} review={review} dismiss={() => setReview(undefined)} />
          )}
        </>
      )}
    </>
  );
}
