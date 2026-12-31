import Link from 'next/link';
import type { Locale } from '@/lib/i18n';
import type { Song } from '@/lib/types';
import { formatTime, type Timeline } from '@/lib/timeline';
import type { Translate } from '../types';
import type { Playback } from '../hooks/usePlayback';
import type { Cues } from '../hooks/useCues';
import type { StudioLayoutKind } from '../hooks/useStudioLayout';
import { Dropdown } from '../StudioMenu';
import LanguageSelect from '@/components/LanguageToggle';
import { UiIcon } from '../StudioIcons';
import { useCommands } from './EditorCommands';
import HistoryButtons from './HistoryButtons';
import RehearsalControls from './RehearsalControls';

export default function CompactTransport({
  layout,
  song,
  playback,
  cues,
  timeline,
  locale,
  changeLocale,
  tt,
}: {
  layout: StudioLayoutKind;
  song: Song;
  playback: Playback;
  cues: Cues;
  timeline: Timeline;
  locale: Locale;
  changeLocale: (locale: Locale) => void;
  tt: Translate;
}) {
  const { open } = useCommands();
  const { playhead, playing, toggleEditorPlayback } = playback;
  const { rendering } = cues;
  const status: string[] = [];
  if (rendering) status.push(tt('transport.rendering', rendering.done, rendering.total));
  else if (playback.status === 'starting') status.push(tt('playback.starting'));
  if (playback.clickOnly) status.push(tt('playback.click-active'));
  if (playback.rehearsal.loop) status.push(tt('transport.loop-on'));
  return (
    <div className="transport compact-transport" data-layout={layout}>
      <div className="compact-playback">
        <button
          type="button"
          className="btn primary compact-play"
          aria-label={tt(playing ? 'transport.stop' : 'transport.play')}
          onClick={toggleEditorPlayback}
          disabled={!playing && (song.sections.length === 0 || rendering !== null)}
        >
          {playing ? (
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
              <rect x="7" y="7" width="10" height="10" rx="2" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
          )}
          <span>{tt(playing ? 'transport.stop' : 'transport.play')}</span>
        </button>
        <div className="compact-time">
          <span className="transport-time" aria-live="off">
            {formatTime(playhead)} / {formatTime(timeline.duration)}
          </span>
          <span className="transport-status" aria-live="polite" title={status.join(' · ')}>
            {status.join(' · ')}
          </span>
        </div>
      </div>
      {layout === 'tablet' && (
        <div className="compact-rehearsal">
          <RehearsalControls playback={playback} duration={timeline.duration} />
        </div>
      )}
      <HistoryButtons />
      <Dropdown
        title={tt('studio.more')}
        tt={tt}
        label={<UiIcon name="more" size={20} />}
        className="editor-icon-btn compact-more"
      >
        {(close, button) => (
          <>
            <label className="compact-language">
              <span>{tt('studio.language')}</span>
              <LanguageSelect
                compact
                locale={locale}
                onChange={changeLocale}
                label={tt('studio.language')}
              />
            </label>
            <Link href="/tutorial" target="_blank" rel="noopener" onClick={close}>
              {tt('nav.tutorial')} ↗
            </Link>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                close();
                open('help', button);
              }}
            >
              {tt('commands.help')}
            </button>
            <p className="hint compact-guidance">
              <strong>{tt('studio.guidance')}</strong>
              {tt('tooltip.timeline')}
            </p>
          </>
        )}
      </Dropdown>
    </div>
  );
}
