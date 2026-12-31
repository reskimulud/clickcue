import type { ReactNode } from 'react';
import type { StudioProject } from '../hooks/useProject';
import type { CloudActions } from './CloudPanel';

export type StudioProjectEntry = {
  status?: StudioProject['syncStatus'];
  message?: string;
  checking?: boolean;
  check?: () => void;
  dismiss?: () => void;
  retry?: () => void;
  manage?: (button: HTMLButtonElement) => void;
  history?: (button: HTMLButtonElement) => void;
  drafts?: ReactNode;
  share?: ReactNode;
  library?: (button: HTMLButtonElement) => void;
};

export type StudioEntries = {
  avatar?: ReactNode;
  title?: ReactNode;
  liveStatus?: ReactNode;
  library?: (button: HTMLButtonElement) => void;
  syncBadge?: ReactNode;
  project?: StudioProjectEntry;
};

export function songActions(
  { sync, syncStatus, history }: StudioProject,
  openCloud: CloudActions['openCloud'],
) {
  const eligible = !!sync && !!openCloud && !['off', 'setupFailed', 'removed'].includes(syncStatus);
  return {
    drafts: eligible && process.env.CLICKCUE_MCP === 'on' && !history.dragging,
    share: eligible && process.env.CLICKCUE_SHARING === 'on',
  };
}
