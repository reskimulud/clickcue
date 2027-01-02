import { useState, type ReactNode } from 'react';
import StudioTrigger from './AccountTrigger';
import type { CloudActions } from './CloudPanel';
import AccountPage, { type Destination } from './AccountPage';
import StudioMenu from '../StudioMenu';
import { SongTitle } from '../StudioHeader';
import { hasVersionHistory, type Detail } from './CloudPanel';
import { buildProjectEntry, LiveStatus, ProjectActions, SyncBadge } from './AccountProject';
import type { Locale } from '@/lib/i18n';
import { UiIcon } from '../StudioIcons';
import { useAccount } from '../hooks/useAccount';
import type { StudioProject } from '../hooks/useProject';
import type { Translate } from '../types';
import { songActions, type StudioEntries } from './accountEntries';
export type { StudioProjectEntry, StudioEntries } from './accountEntries';

type Props = {
  duration: number;
  children: (entries: StudioEntries) => ReactNode;
  tt: Translate;
  state: StudioProject;
  changeLocale: (locale: Locale) => void;
  compact?: boolean;
} & Omit<CloudActions, 'close'>;

function destinationsFor(sync: StudioProject['sync']): Destination[] {
  const destinations: Destination[] = [];
  if (sync) destinations.push('library');
  if (process.env.CLICKCUE_MCP === 'on') destinations.push('assistants');
  destinations.push('settings');
  return destinations;
}

function accountLinks(
  destinations: Destination[],
  busy: boolean,
  page: boolean,
  selected: Destination,
  tt: Translate,
  navigate: (next: Destination) => void,
) {
  const icons = { library: 'waveform', assistants: 'link', settings: 'pencil' } as const;
  return destinations.map((key) => (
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
}

function projectCheck(
  status: StudioProject['syncStatus'] | undefined,
  popup: HTMLButtonElement | 'song' | undefined,
  setPopup: (value: HTMLButtonElement | 'song' | undefined) => void,
  check: () => void,
) {
  if (!status && popup !== 'song') return undefined;
  return () => {
    setPopup('song');
    check();
  };
}

function AccountMenu({
  menu,
  user,
  checking,
  title,
  close,
  tt,
  links,
  signOut,
}: {
  menu?: HTMLButtonElement;
  user: { id: string; email: string } | null;
  checking: boolean;
  title: string;
  close: () => void;
  tt: Translate;
  links: ReactNode;
  signOut: ReactNode;
}) {
  if (!menu) return null;
  if (!user && !checking) return null;
  return (
    <StudioMenu anchor={menu} checking={checking} title={title} close={close}>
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
  );
}

export default function AccountControls({
  tt,
  state,
  changeLocale,
  duration,
  children,
  compact = false,
  ...cloud
}: Props) {
  const { sync, syncStatus } = state;
  const account = useAccount(state.flushSave, sync);
  const { user, message, busy } = account;
  const destinations = destinationsFor(sync);
  const [selected, select] = useState<Destination>(destinations[0]);
  const [detail, setDetail] = useState<Detail>();
  const [page, setPage] = useState(Boolean(message));
  const [popup, setPopup] = useState<HTMLButtonElement | 'song'>();
  const menu = popup === 'song' ? undefined : popup;
  const status = sync && user ? syncStatus : undefined;
  const checking = account.session === 'checking';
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
  const links = accountLinks(destinations, busy, page, selected, tt, navigate);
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
      <UiIcon name="logout" size={20} />
      {tt('account.signOut')}
    </button>
  );
  const title = tt('account.title');
  const syncText = status ? tt('sync.' + status) : undefined;
  const check = projectCheck(status, popup, setPopup, account.check);
  const project = buildProjectEntry({
    state,
    user,
    session: account.session,
    sync,
    syncStatus,
    status,
    checking,
    check,
    dismiss: () => setPopup(undefined),
    library,
    openCloud: cloud.openCloud,
    locale: cloud.locale,
    drafts,
    share,
    tt,
    retry: account.check,
  });
  const hasHistory = cloud.openCloud ? hasVersionHistory(syncStatus) : false;
  const projectActions = (dismiss: () => void, button: HTMLButtonElement) => (
    <ProjectActions
      synchronizing={!!user && !!sync}
      syncStatus={syncStatus}
      openCloud={cloud.openCloud}
      hasHistory={hasHistory}
      drafts={drafts}
      share={share}
      state={state}
      user={user}
      sync={sync}
      locale={cloud.locale}
      tt={tt}
      dismiss={dismiss}
      library={library}
      button={button}
    />
  );
  const syncBadge = <SyncBadge status={status} syncStatus={syncStatus} syncText={syncText} />;
  return (
    <>
      {children({
        avatar: <StudioTrigger {...{ account, tt, avatar, enter }} expanded={page || !!menu} />,
        liveStatus: status && <LiveStatus syncStatus={syncStatus} tt={tt} />,
        library: status ? library : undefined,
        syncBadge,
        project,
        title: !compact && (
          <SongTitle
            state={state}
            duration={duration}
            status={status}
            checking={popup === 'song' && checking}
            check={check}
            dismiss={() => setPopup(undefined)}
          >
            {(dismiss, button) => projectActions(dismiss, button)}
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
      <AccountMenu
        menu={menu}
        user={user}
        checking={checking}
        title={title}
        close={() => setPopup(undefined)}
        tt={tt}
        links={links}
        signOut={signOut}
      />
    </>
  );
}
