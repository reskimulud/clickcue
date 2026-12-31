import type { ReactNode } from 'react';
import Link from 'next/link';
import type { Locale } from '@/lib/i18n';
import type { Translate, Mode } from './types';
import { formatTime } from '@/lib/timeline';
import type { StudioProject } from './hooks/useProject';
import { Dropdown } from './StudioMenu';
import { UiIcon } from './StudioIcons';
import { useCommands } from './editor/EditorCommands';
import Brand from '@/components/Brand';
import LanguageToggle from '@/components/LanguageToggle';

export default function StudioHeader({
  children,
  avatar,
  mode,
  setMode,
  locale,
  setAppLocale,
  tt,
}: {
  children?: ReactNode;
  avatar?: ReactNode;
  mode: Mode;
  setMode: (mode: Mode) => void;
  locale: Locale;
  setAppLocale: (locale: Locale) => void;
  tt: Translate;
}) {
  return (
    <header className="studio-header">
      <div className="studio-brand">
        <Brand locale={locale} />
        <div className="studio-tabs" role="tablist" aria-label={tt('aria.studio-mode')}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'editor'}
            className={mode === 'editor' ? 'active' : ''}
            onClick={() => setMode('editor')}
          >
            {tt('studio.editor')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'live'}
            className={mode === 'live' ? 'active' : ''}
            onClick={() => setMode('live')}
          >
            {tt('studio.live-mode')}
          </button>
        </div>
      </div>
      {children}
      <div className="studio-top-actions">
        {mode === 'editor' ? <EditorHelp /> : <StudioHelp tt={tt} />}
        <LanguageToggle
          compact
          locale={locale}
          onChange={setAppLocale}
          label={tt('studio.language')}
        />
        {avatar}
      </div>
    </header>
  );
}

export function StudioHelp({ tt }: { tt: Translate }) {
  return (
    <Link
      className="studio-help"
      href="/tutorial"
      target="_blank"
      rel="noopener"
      aria-label={tt('nav.tutorial')}
      title={tt('nav.tutorial')}
    >
      ?
    </Link>
  );
}

function EditorHelp() {
  const { tt, open } = useCommands();
  return (
    <Dropdown title={tt('studio.help')} tt={tt} label="?" className="studio-help">
      {(close, button) => (
        <>
          <Link href="/tutorial" target="_blank" rel="noopener" onClick={close}>
            {tt('nav.tutorial')} ↗
          </Link>
          <button
            type="button"
            aria-keyshortcuts="?"
            aria-haspopup="dialog"
            onClick={() => {
              close();
              open('help', button);
            }}
          >
            {tt('commands.help')} <kbd aria-hidden="true">?</kbd>
          </button>
          <p>{tt('tooltip.timeline')}</p>
          <p>{tt('cueEdit.hint')}</p>
          <p>{tt('tooltip.output')}</p>
        </>
      )}
    </Dropdown>
  );
}

export function SongTitle({
  state,
  duration,
  children,
  status,
  checking,
  check,
  dismiss,
}: {
  state: StudioProject;
  duration: number;
  children?: (close: () => void, button: HTMLButtonElement) => ReactNode;
  status?: StudioProject['syncStatus'];
  checking?: boolean;
  check?: () => void;
  dismiss?: () => void;
}) {
  const { tt } = useCommands();
  const {
    project: { song },
    updateSong,
  } = state;
  const message = status && tt('sync.' + status);
  return (
    <div className="song-title">
      <input
        aria-label={tt('project.title-label')}
        value={song.title}
        onChange={(event) => {
          const title = event.target.value;
          updateSong((song) => ({ ...song, title }), 'title');
        }}
        placeholder={tt('project.title-placeholder')}
        maxLength={120}
      />
      <Dropdown
        key={check ? 'online' : 'local'}
        title={tt('account.songActions')}
        tt={tt}
        className="btn subtle song-actions"
        onOpen={check}
        onClose={dismiss}
        checking={checking}
        describedBy={message ? 'song-sync-state' : undefined}
        label={
          <>
            <UiIcon name="chevron" size={18} />
            {status && (
              <span id="song-sync-state" className="song-status" data-sync={status} role="status">
                <UiIcon
                  name={status === 'synced' ? 'check' : status === 'waiting' ? 'stopwatch' : 'info'}
                  size={18}
                />
                <span>{message}</span>
              </span>
            )}
          </>
        }
      >
        {(close, button) => (
          <>
            <strong>{song.title || tt('sync.untitled')}</strong>
            <p>
              {tt(
                'project.sections-count',
                song.sections.length,
                formatTime(duration),
                song.cues.length,
              )}
            </p>
            {checking ? (
              <p role="status">{tt('account.checking')}</p>
            ) : (
              <>
                {message && <p>{message}</p>}
                {children?.(close, button)}
              </>
            )}
          </>
        )}
      </Dropdown>
    </div>
  );
}
