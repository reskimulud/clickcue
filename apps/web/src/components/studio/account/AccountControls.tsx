import { useRef, useState, type RefObject } from 'react';
import DraftReview from '@/components/assistants/DraftReview';
import ShareButton from '@/components/sharing/ShareDialog';
import type { CloudActions } from './CloudPanel';
import AccountPage, { type Destination } from './AccountPage';
import AccountMenu from './AccountMenu';
import type { Locale } from '@/lib/i18n';
import { UiIcon } from '../StudioIcons';
import { useAccount } from '../hooks/useAccount';
import type { StudioProject } from '../hooks/useProject';
import type { Translate } from '../types';

type Props = {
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
  trigger,
  account,
  tt,
  state,
  avatar,
  enter,
  expanded,
}: {
  trigger: RefObject<HTMLButtonElement | null>;
  account: ReturnType<typeof useAccount>;
  tt: Translate;
  state: StudioProject;
  avatar?: string;
  enter: () => void;
  expanded: boolean;
}) {
  const { session, user } = account;
  const checking = session === 'checking';
  const title = tt('account.title');
  const { sync, syncStatus } = state;
  return (
    <button
      type="button"
      ref={trigger}
      className="btn subtle small account-trigger"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      data-active={!!user}
      data-sync={sync && user ? syncStatus : undefined}
      title={sync && user ? tt('sync.' + syncStatus) : title}
      aria-label={user ? title : undefined}
      aria-disabled={checking}
      onClick={checking ? undefined : enter}
    >
      {checking ? (
        <span role="status">{tt('account.checking')}</span>
      ) : (
        (avatar ?? tt(session === 'signedOut' ? 'account.signIn' : 'account.title'))
      )}
    </button>
  );
}

export default function AccountControls({ tt, state, changeLocale, ...cloud }: Props) {
  const { sync, project } = state;
  const account = useAccount(state.flushSave, sync);
  const { user, message, busy, session } = account;
  const destinations: Destination[] = [];
  if (sync) destinations.push('library');
  if (process.env.CLICKCUE_MCP === 'on') destinations.push('assistants');
  destinations.push('settings');
  const [selected, select] = useState<Destination>(destinations[0]);
  const [page, setPage] = useState(Boolean(message));
  const [popup, setPopup] = useState<'menu' | 'song'>();
  const checking = session === 'checking';
  // Keep a failed entry on the account page even if the network recovers.
  if (popup && !checking && !user) {
    setPopup(undefined);
    setPage(true);
  }
  const anchor = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { drafts, share } = songActions(state, cloud.openCloud);

  function close() {
    setPopup(undefined);
    setPage(false);
    account.dismiss();
    trigger.current?.focus({ preventScroll: true });
  }
  function navigate(next: Destination) {
    setPopup(undefined);
    select(next);
    setPage(true);
  }
  function enter() {
    anchor.current = trigger.current;
    if (user) setPopup('menu');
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
      {(user || popup === 'song') && (drafts || share) && (
        <button
          type="button"
          className="btn subtle song-actions"
          aria-haspopup="dialog"
          aria-label={tt('account.songActions')}
          title={tt('account.songActions')}
          onClick={(e) => {
            anchor.current = e.currentTarget;
            setPopup('song');
            account.check();
          }}
        >
          <UiIcon name="more" size={20} />
        </button>
      )}
      <StudioTrigger
        {...{ trigger, account, tt, state, avatar, enter }}
        expanded={page || popup === 'menu'}
      />
      {page && (
        <AccountPage
          {...{ account, tt, state, changeLocale, selected, cloud, close, avatar, links, signOut }}
          expanded={popup === 'menu'}
          openMenu={(button) => {
            anchor.current = button;
            setPopup('menu');
          }}
          retry={account.check}
        />
      )}
      {popup && (user || checking) && (
        <AccountMenu
          anchor={anchor}
          checking={checking}
          title={popup === 'song' ? tt('account.songActions') : title}
          close={() => setPopup(undefined)}
        >
          <div className="command-body" key={user?.id}>
            {checking ? (
              <span role="status">{tt('account.checking')}</span>
            ) : (
              user &&
              (popup === 'menu' ? (
                <>
                  <strong>{user.email}</strong>
                  {links}
                  {signOut}
                </>
              ) : (
                <>
                  <strong>{project.song.title || tt('sync.untitled')}</strong>
                  {drafts && (
                    <DraftReview
                      key={project.id}
                      state={state}
                      owner={user.id}
                      locale={cloud.locale}
                      tt={tt}
                    />
                  )}
                  {share && sync && <ShareButton key={'share-' + project.id} sync={sync} />}
                </>
              ))
            )}
          </div>
        </AccountMenu>
      )}
    </>
  );
}
