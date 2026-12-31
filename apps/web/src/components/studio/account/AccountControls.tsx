import { useState, type ReactNode } from 'react';
import DraftReview from '@/components/assistants/DraftReview';
import ShareButton from '@/components/sharing/ShareDialog';
import type { CloudActions } from './CloudPanel';
import AccountPage, { type Destination } from './AccountPage';
import StudioMenu from '../StudioMenu';
import { SongTitle } from '../StudioHeader';
import { hasVersionHistory, type Detail } from './CloudPanel';
import type { Locale } from '@/lib/i18n';
import { UiIcon } from '../StudioIcons';
import { useAccount } from '../hooks/useAccount';
import type { StudioProject } from '../hooks/useProject';
import type { Translate } from '../types';

export type StudioEntries = {
  avatar?: ReactNode;
  title?: ReactNode;
  liveStatus?: ReactNode;
  library?: (button: HTMLButtonElement) => void;
};
type Props = {
  duration: number;
  children: (entries: StudioEntries) => ReactNode;
  tt: Translate;
  state: StudioProject;
  changeLocale: (locale: Locale) => void;
} & Omit<CloudActions, 'close'>;

function songActions(
  { sync, syncStatus, history }: StudioProject,
  openCloud: CloudActions['openCloud'],
) {
  const eligible = !!sync && !!openCloud && !['off', 'setupFailed', 'removed'].includes(syncStatus);
  return {
    drafts: eligible && process.env.CLICKCUE_MCP === 'on' && !history.dragging,
    share: eligible && process.env.CLICKCUE_SHARING === 'on',
  };
}

function StudioTrigger({
  account,
  tt,
  avatar,
  enter,
  expanded,
}: {
  account: ReturnType<typeof useAccount>;
  tt: Translate;
  avatar?: string;
  enter: (button: HTMLButtonElement) => void;
  expanded: boolean;
}) {
  const { session, user } = account;
  const checking = session === 'checking';
  const title = tt('account.title');

  return (
    <button
      type="button"
      className="btn subtle small account-trigger"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      data-active={!!user}
      title={title}
      aria-label={user ? title : undefined}
      aria-disabled={checking}
      onClick={checking ? undefined : (event) => enter(event.currentTarget)}
    >
      {checking ? (
        <span role="status">{tt('account.checking')}</span>
      ) : (
        (avatar ?? tt(session === 'signedOut' ? 'account.signIn' : 'account.title'))
      )}
    </button>
  );
}

export default function AccountControls({
  tt,
  state,
  changeLocale,
  duration,
  children,
  ...cloud
}: Props) {
  const { sync, syncStatus, project } = state;
  const account = useAccount(state.flushSave, sync);
  const { user, message, busy, session } = account;
  const destinations: Destination[] = [];
  if (sync) destinations.push('library');
  if (process.env.CLICKCUE_MCP === 'on') destinations.push('assistants');
  destinations.push('settings');
  const [selected, select] = useState<Destination>(destinations[0]);
  const [detail, setDetail] = useState<Detail>();
  const [page, setPage] = useState(Boolean(message));
  const [popup, setPopup] = useState<HTMLButtonElement | 'song'>();
  const menu = popup === 'song' ? undefined : popup;
  const status = sync && user ? syncStatus : undefined;
  const checking = session === 'checking';
  // Keep a failed entry on the account page even if the network recovers.
  if (popup && !checking && !user) {
    setPopup(undefined);
    setPage(true);
  }
  const [origin, setOrigin] = useState<HTMLButtonElement>();
  const { drafts, share } = songActions(state, cloud.openCloud);

  function close() {
    setPopup(undefined);
    setPage(false);
    setOrigin(undefined);
    account.dismiss();
    setDetail(undefined);
    (origin?.isConnected
      ? origin
      : document.querySelector<HTMLButtonElement>('.account-trigger')
    )?.focus({
      preventScroll: true,
    });
  }
  function navigate(next: Destination, target?: Detail) {
    setDetail(target);
    setPopup(undefined);
    select(next);
    setPage(true);
  }
  function library(button: HTMLButtonElement, target?: Detail) {
    setOrigin(button);
    navigate('library', target);
    if (!target) account.check();
  }
  function enter(button: HTMLButtonElement) {
    setOrigin(button);
    if (user) setPopup(button);
    else navigate(destinations[0]);
    account.check();
  }
  const avatar = user?.email.slice(0, 1).toUpperCase();
  const icons = { library: 'waveform', assistants: 'link', settings: 'pencil' } as const;
  const links = destinations.map((key) => (
    <button
      type="button"
      key={key}
      disabled={busy}
      aria-current={page && selected === key ? 'page' : undefined}
      onClick={() => navigate(key)}
    >
      <UiIcon name={icons[key]} size={20} />
      {tt('account.' + key)}
    </button>
  ));
  const signOut = (
    <button
      type="button"
      className="account-signout"
      disabled={busy}
      onClick={() => {
        navigate('settings');
        void account.run('sign-out');
      }}
    >
      {tt('account.signOut')}
    </button>
  );
  const title = tt('account.title');
  return (
    <>
      {children({
        avatar: <StudioTrigger {...{ account, tt, avatar, enter }} expanded={page || !!menu} />,
        liveStatus: status && (
          <span className="song-status" data-sync={syncStatus} role="status">
            <UiIcon name={syncStatus === 'synced' ? 'check' : 'info'} size={18} />
            {tt('sync.' + syncStatus)}
          </span>
        ),
        library: status ? library : undefined,
        title: (
          <SongTitle
            state={state}
            duration={duration}
            status={status}
            checking={popup === 'song' && checking}
            check={
              status || popup === 'song'
                ? () => {
                    setPopup('song');
                    account.check();
                  }
                : undefined
            }
            dismiss={() => setPopup(undefined)}
          >
            {(dismiss, button) =>
              user &&
              sync && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      dismiss();
                      library(button, 'sync');
                    }}
                  >
                    <UiIcon name="swap" size={18} />
                    {tt(
                      syncStatus === 'off' || syncStatus === 'setupFailed'
                        ? 'sync.enable'
                        : 'sync.manage',
                    )}
                  </button>
                  {cloud.openCloud && hasVersionHistory(syncStatus) && (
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
                  {drafts && (
                    <DraftReview
                      key={project.id}
                      state={state}
                      owner={user.id}
                      locale={cloud.locale}
                      tt={tt}
                    />
                  )}
                  {share && <ShareButton key={'share-' + project.id} sync={sync} />}
                </>
              )
            }
          </SongTitle>
        ),
      })}
      {page && (
        <AccountPage
          {...{
            account,
            tt,
            state,
            changeLocale,
            selected,
            cloud,
            close,
            avatar,
            links,
            signOut,
            detail,
          }}
          expanded={!!menu}
          openMenu={setPopup}
          retry={account.check}
        />
      )}
      {menu && (user || checking) && (
        <StudioMenu
          anchor={menu}
          checking={checking}
          title={title}
          close={() => setPopup(undefined)}
        >
          <div className="command-body" key={user?.id}>
            {checking ? (
              <span role="status">{tt('account.checking')}</span>
            ) : (
              user && (
                <>
                  <strong>{user.email}</strong>
                  {links}
                  {signOut}
                </>
              )
            )}
          </div>
        </StudioMenu>
      )}
    </>
  );
}
