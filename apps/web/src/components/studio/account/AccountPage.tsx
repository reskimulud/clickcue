import { useRef, useLayoutEffect, type ReactNode } from 'react';
import ConnectedAssistants from '@/components/assistants/ConnectedAssistants';
import Brand from '@/components/Brand';
import LanguageToggle from '@/components/LanguageToggle';
import type { Locale } from '@/lib/i18n';
import { StudioHelp } from '../StudioHeader';
import type { useAccount } from '../hooks/useAccount';
import type { StudioProject } from '../hooks/useProject';
import type { Translate } from '../types';
import AccountSettings, { Consent } from './AccountSettings';
import CloudPanel, { type Detail, type CloudActions } from './CloudPanel';

export type Destination = 'library' | 'assistants' | 'settings';
type Content = {
  detail?: Detail;
  account: ReturnType<typeof useAccount>;
  state: StudioProject;
  cloud: Omit<CloudActions, 'close'>;
  selected: Destination;
  tt: Translate;
  retry: () => void;
  close: () => void;
  avatar?: string;
};
type Props = Content & {
  changeLocale: (locale: Locale) => void;
  avatar?: string;
  links: ReactNode;
  signOut: ReactNode;
  expanded: boolean;
  openMenu: (button: HTMLButtonElement) => void;
};

function Body({ detail, account, state, cloud, selected, tt, retry, close, avatar }: Content) {
  const { user, session, busy } = account;
  const { sync, syncStatus, project } = state;
  const title = tt('account.title');
  const checking = session === 'checking';
  const consent = { tt, account, sync: !!sync };
  return (
    <fieldset disabled={busy} aria-label={title}>
      {!user ? (
        <>
          <p role="status">{tt('account.' + session)}</p>
          {session === 'unavailable' ? (
            <button type="button" className="btn subtle" onClick={retry}>
              {tt('account.retry')}
            </button>
          ) : (
            !checking && <Consent {...consent} />
          )}
        </>
      ) : selected === 'settings' ? (
        <AccountSettings {...consent} avatar={avatar} />
      ) : selected === 'assistants' ? (
        <ConnectedAssistants owner={user.id} />
      ) : (
        sync && (
          <CloudPanel
            detail={detail}
            key={project.id}
            sync={sync}
            status={syncStatus}
            current={project.id}
            title={project.song.title || tt('sync.untitled')}
            tt={tt}
            {...cloud}
            close={close}
          />
        )
      )}
    </fieldset>
  );
}

export default function AccountPage({
  account,
  state,
  cloud,
  selected,
  tt,
  changeLocale,
  detail,
  avatar,
  links,
  signOut,
  expanded,
  openMenu,
  retry,
  close,
}: Props) {
  const { user, session, busy, message } = account;
  const checking = session === 'checking';
  const title = tt('account.title');
  const inline = user && selected === 'settings' && (message === 'recent' || message === 'revoked');
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    dialog.current?.showModal();
    heading.current?.focus();
  }, [selected, user?.id]);
  return (
    <dialog className="account-page" ref={dialog} aria-label={title} onClose={close}>
      <header className="account-header">
        <Brand locale={cloud.locale} />
        <button
          type="button"
          className="btn subtle account-back"
          aria-label={tt('account.back')}
          onClick={() => dialog.current?.close()}
        >
          <span aria-hidden="true">←</span>
          <span>{tt('account.back')}</span>
        </button>
        <StudioHelp tt={tt} />
        <LanguageToggle
          compact
          locale={cloud.locale}
          onChange={changeLocale}
          label={tt('studio.language')}
        />
        {user && (
          <button
            type="button"
            disabled={busy}
            className="btn subtle account-avatar"
            aria-label={title}
            aria-haspopup="dialog"
            aria-expanded={expanded}
            onClick={(e) => openMenu(e.currentTarget)}
          >
            {avatar}
          </button>
        )}
      </header>
      {user && (
        <nav className="account-nav" aria-label={title}>
          <div className="account-nav-profile">
            <span className="account-nav-avatar" aria-hidden="true">
              {avatar}
            </span>
            <div>
              <strong>{user.email}</strong>
              <span>{tt('account.signedInGoogle')}</span>
            </div>
          </div>
          {links}
          {signOut}
        </nav>
      )}
      <div className="account-scroll" key={(user?.id ?? 'guest') + selected}>
        <div className={'account-content' + (user ? '' : ' account-auth-card')}>
          {!user && <span className="brand-mark account-auth-logo" aria-hidden="true" />}
          <div className="account-heading">
            <h1 ref={heading} tabIndex={-1}>
              {user
                ? tt('account.' + selected)
                : checking || session === 'unavailable'
                  ? title
                  : tt('account.signIn')}
            </h1>
            {user && <p>{tt('account.' + selected + 'Info')}</p>}
          </div>
          <div role="status" className="account-status">
            {busy ? tt('account.busy') : !inline && message && tt('account.' + message)}
          </div>
          {message === 'saveFailed' && (
            <button type="button" className="btn subtle" onClick={cloud.backup}>
              {tt('account.backup')}
            </button>
          )}
          <Body
            detail={detail}
            {...{ account, state, cloud, selected, tt, retry, avatar }}
            close={() => dialog.current?.close()}
          />
        </div>
      </div>
    </dialog>
  );
}
