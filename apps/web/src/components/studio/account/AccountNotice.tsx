import type { Translate } from '../types';

export default function AccountNotice({ tt }: { tt: Translate }) {
  return (
    <details className="account-notice">
      <summary>{tt('account.privacy')}</summary>
      <ul>
        <li>{tt('account.data')}</li>
        <li>{tt('account.retention')}</li>
        <li>{tt('account.recovery')}</li>
        {process.env.CLICKCUE_SHARING === 'on' && <li>{tt('share.privacy')}</li>}
        {process.env.CLICKCUE_MCP === 'on' && <li>{tt('assistant.privacy')}</li>}
      </ul>
    </details>
  );
}
