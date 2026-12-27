import RehearsalControls from './RehearsalControls';
import { MenuButton, useCommands } from './EditorCommands';
import type { Song } from '@/lib/types';
import { formatTime, type Timeline } from '@/lib/timeline';
import type { Translate } from '../types';
import { rangeFill } from '../controls';
import InfoTooltip from '../InfoTooltip';
import type { Cues } from '../hooks/useCues';
import type { Playback } from '../hooks/usePlayback';

const MIN_PX_PER_SECOND = 16;
const MAX_PX_PER_SECOND = 160;

export default function Transport({
  song,
  playback,
  cues,
  timeline,
  pxPerSecond,
  setPxPerSecond,
  tt,
}: {
  song: Song;
  playback: Playback;
  cues: Cues;
  timeline: Timeline;
  pxPerSecond: number;
  setPxPerSecond: (px: number) => void;
  tt: Translate;
}) {
  const { run, enabled } = useCommands();
  const { playhead, playing, toggleEditorPlayback } = playback;
  const { rendering, renderAllCues } = cues;

  return (
    <div className="transport">
      <button
        type="button"
        className="btn primary"
        onClick={toggleEditorPlayback}
        disabled={!playing && (song.sections.length === 0 || rendering !== null)}
      >
        {playing ? (
          <>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
              <rect x="7" y="7" width="10" height="10" rx="2" />
            </svg>
            {tt('transport.stop')}
          </>
        ) : (
          <>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
            {tt('transport.play')}
          </>
        )}
      </button>
      <span className="transport-time" aria-live="off">
        {formatTime(playhead)} / {formatTime(timeline.duration)}
      </span>
      <span className="pill" aria-live="polite">
        {playback.status === 'starting'
          ? tt('playback.starting')
          : playback.clickOnly
            ? tt('playback.click-active')
            : tt('transport.cue-count', song.cues.length)}
      </span>
      <RehearsalControls playback={playback} duration={timeline.duration} />
      <div className="transport-tools">
        <MenuButton menu="timeline" />
        <button
          type="button"
          className="btn subtle small"
          onClick={() => run('addSection')}
          disabled={!enabled('addSection')}
        >
          {tt('transport.add-section')}
        </button>
        <button
          type="button"
          className="btn subtle small"
          onClick={() => run('addCue')}
          disabled={!enabled('addCue')}
        >
          {tt('transport.add-cue')}
        </button>
        <button
          type="button"
          className="btn subtle small"
          onClick={() => void renderAllCues()}
          disabled={rendering !== null || song.cues.length === 0}
        >
          {rendering
            ? tt('transport.rendering', rendering.done, rendering.total)
            : tt('transport.render-all')}
        </button>
        <label className="zoom-control">
          <span>{tt('transport.zoom')}</span>
          <input
            type="range"
            min={MIN_PX_PER_SECOND}
            max={MAX_PX_PER_SECOND}
            step={4}
            value={pxPerSecond}
            style={rangeFill(pxPerSecond, MIN_PX_PER_SECOND, MAX_PX_PER_SECOND)}
            onChange={(event) => setPxPerSecond(Number(event.target.value))}
            aria-label={tt('aria.zoom')}
          />
        </label>
        <InfoTooltip text={tt('tooltip.timeline')} label={tt('tooltip.info')} />
      </div>
    </div>
  );
}
