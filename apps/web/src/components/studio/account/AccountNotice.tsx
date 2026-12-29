import type { Translate } from '../types';

export default function AccountNotice({ tt }: { tt: Translate }) {
  return (
    <details>
      <summary>{tt('account.privacy')}</summary>
      <p>{tt('account.data')}</p>
      <p>{tt('account.retention')}</p>
      <p>{tt('account.recovery')}</p>
      {process.env.CLICKCUE_SHARING === 'on' && <p>{tt('share.privacy')}</p>}
      {process.env.CLICKCUE_MCP === 'on' && <p>{tt('assistant.privacy')}</p>}
    </details>
  );
}
