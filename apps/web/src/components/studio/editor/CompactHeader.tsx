import type { ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import Brand from '@/components/Brand';
import type { Mode, Translate } from '../types';
import type { StudioLayoutKind } from '../hooks/useStudioLayout';
import { UiIcon } from '../StudioIcons';

export function CompactTitleButton({
  title,
  tt,
  onOpen,
}: {
  title: string;
  tt: Translate;
  onOpen: (opener: HTMLButtonElement) => void;
}) {
  const label = tt('studio.project-title', title || tt('sync.untitled'));
  return (
    <button
      type="button"
      className="compact-title-btn"
      aria-label={label}
      title={label}
      onClick={(event) => onOpen(event.currentTarget)}
    >
      <span className="compact-title-text">{title || tt('sync.untitled')}</span>
      <UiIcon name="chevron" size={16} />
    </button>
  );
}

export default function CompactHeader({
  layout,
  mode,
  setMode,
  locale,
  tt,
  title,
  syncBadge,
  avatar,
}: {
  layout: StudioLayoutKind;
  mode: Mode;
  setMode: (mode: Mode) => void;
  locale: Locale;
  tt: Translate;
  title: ReactNode;
  syncBadge?: ReactNode;
  avatar?: ReactNode;
}) {
  const next: Mode = mode === 'editor' ? 'live' : 'editor';
  const label = tt(next === 'live' ? 'studio.live-mode' : 'studio.editor');
  const short = tt(next === 'live' ? 'studio.live-short' : 'studio.edit-short');
  return (
    <header className="studio-header compact-header" data-layout={layout}>
      <div className="compact-brand">
        <Brand locale={locale} />
      </div>
      <div className="compact-title-slot">{title}</div>
      {syncBadge ? <div className="compact-sync-slot">{syncBadge}</div> : null}
      <button
        type="button"
        className="compact-mode-btn"
        aria-label={`${short} · ${label}`}
        title={label}
        onClick={() => setMode(next)}
      >
        {short}
      </button>
      {avatar ? <div className="compact-avatar-slot">{avatar}</div> : null}
    </header>
  );
}
