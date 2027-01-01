import type { useAccount } from '../hooks/useAccount';
import type { Translate } from '../types';

export default function StudioTrigger({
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
