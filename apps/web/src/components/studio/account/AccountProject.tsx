import DraftReview from '@/components/assistants/DraftReview';
import ShareButton from '@/components/sharing/ShareDialog';
import { UiIcon } from '../StudioIcons';
import type { Locale } from '@/lib/i18n';
import type { CloudActions } from './CloudPanel';
import { hasVersionHistory, type Detail } from './CloudPanel';
import type { StudioProject } from '../hooks/useProject';
import type { Translate } from '../types';
import type { StudioProjectEntry } from './accountEntries';

type Session = string | { id: string; email: string };

export function sessionDetail(session: Session, tt: Translate) {
  if (session === 'checking') return tt('account.checking');
  if (session === 'signedOut') return tt('account.signedOut');
  if (session === 'unavailable') return tt('account.unavailable');
  if (session === 'expired') return tt('account.expired');
  return undefined;
}

type EntryArgs = {
  state: StudioProject;
  user: { id: string; email: string } | null;
  session: Session;
  sync: StudioProject['sync'];
  syncStatus: StudioProject['syncStatus'];
  status: StudioProject['syncStatus'] | undefined;
  checking: boolean;
  check: (() => void) | undefined;
  dismiss: () => void;
  library: (button: HTMLButtonElement, target?: Detail) => void;
  openCloud: CloudActions['openCloud'];
  locale: Locale;
  drafts: boolean;
  share: boolean;
  tt: Translate;
  retry: () => void;
};

export function buildProjectEntry({
  state,
  user,
  session,
  sync,
  syncStatus,
  status,
  checking,
  check,
  dismiss,
  library,
  openCloud,
  locale,
  drafts,
  share,
  tt,
  retry,
}: EntryArgs): StudioProjectEntry {
  const eligible = !!user && !!sync;
  const projectId = state.project.id;
  const syncText = status ? tt('sync.' + status) : undefined;
  return {
    status,
    message: syncText ?? sessionDetail(session, tt),
    checking,
    check,
    dismiss,
    retry: session === 'unavailable' ? retry : undefined,
    library: status ? library : undefined,
    manage: eligible
      ? (button) => {
          dismiss();
          library(button, 'sync');
        }
      : undefined,
    history:
      eligible && openCloud && hasVersionHistory(syncStatus)
        ? (button) => {
            dismiss();
            library(button, 'history');
          }
        : undefined,
    drafts:
      eligible && drafts ? (
        <DraftReview key={projectId} state={state} owner={user!.id} locale={locale} tt={tt} />
      ) : undefined,
    share: eligible && share ? <ShareButton key={'share-' + projectId} sync={sync!} /> : undefined,
  };
}

export function ProjectActions({
  synchronizing,
  syncStatus,
  openCloud,
  hasHistory,
  drafts,
  share,
  state,
  user,
  sync,
  locale,
  tt,
  dismiss,
  library,
  button,
}: {
  synchronizing: boolean;
  syncStatus: StudioProject['syncStatus'];
  openCloud: CloudActions['openCloud'];
  hasHistory: boolean;
  drafts: boolean;
  share: boolean;
  state: StudioProject;
  user: { id: string; email: string } | null;
  sync: StudioProject['sync'];
  locale: Locale;
  tt: Translate;
  dismiss: () => void;
  library: (button: HTMLButtonElement, target?: Detail) => void;
  button: HTMLButtonElement;
}) {
  if (!synchronizing) return null;
  const projectId = state.project.id;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          dismiss();
          library(button, 'sync');
        }}
      >
        <UiIcon name="swap" size={18} />
        {tt(syncStatus === 'off' || syncStatus === 'setupFailed' ? 'sync.enable' : 'sync.manage')}
      </button>
      {openCloud && hasHistory && (
        <button
          type="button"
          onClick={() => {
            dismiss();
            library(button, 'history');
          }}
        >
          <UiIcon name="stopwatch" size={18} />
          {tt('cloud.history')}
        </button>
      )}
      {drafts && user && (
        <DraftReview key={projectId} state={state} owner={user.id} locale={locale} tt={tt} />
      )}
      {share && sync && <ShareButton key={'share-' + projectId} sync={sync} />}
    </>
  );
}

export function SyncBadge({
  status,
  syncStatus,
  syncText,
}: {
  status?: StudioProject['syncStatus'];
  syncStatus: StudioProject['syncStatus'];
  syncText?: string;
}) {
  if (!status) return null;
  return (
    <span
      className="song-status compact-sync"
      data-sync={syncStatus}
      role="status"
      aria-label={syncText}
      title={syncText}
    >
      <UiIcon
        name={syncStatus === 'synced' ? 'check' : syncStatus === 'waiting' ? 'stopwatch' : 'info'}
        size={18}
      />
      <span className="visually-hidden">{syncText}</span>
    </span>
  );
}

export function LiveStatus({
  syncStatus,
  tt,
}: {
  syncStatus: StudioProject['syncStatus'];
  tt: Translate;
}) {
  return (
    <span className="song-status" data-sync={syncStatus} role="status">
      <UiIcon name={syncStatus === 'synced' ? 'check' : 'info'} size={18} />
      {tt('sync.' + syncStatus)}
    </span>
  );
}
