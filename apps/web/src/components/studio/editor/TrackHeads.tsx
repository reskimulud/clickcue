import OutputRouting from '../OutputRouting';
import { useRef, type RefObject } from 'react';
import type { ReferenceTrack } from '@/lib/types';
import { syncReferenceScroll } from '@/lib/referenceScroll';
import type { Translate } from '../types';
import MixerChannel from './MixerChannel';
import { TrackIcon } from '../StudioIcons';
import { DIVIDER_HEIGHT, type trackMetrics } from './trackLayout';
type Metrics = ReturnType<typeof trackMetrics>;
import type { Mixer } from '../hooks/useMixer';
import type { Playback } from '../hooks/usePlayback';
import type { References } from '../hooks/useReferences';

export default function TrackHeads({
  references,
  playback,
  mixer,
  tracks,
  cueLaneHeight,
  refHeadsScrollRef,
  refLanesScrollRef,
  compact = false,
  metrics,
  tt,
}: {
  references: ReferenceTrack[];
  playback: Playback;
  mixer: Mixer;
  tracks: References;
  cueLaneHeight: number;
  refHeadsScrollRef: RefObject<HTMLDivElement | null>;
  refLanesScrollRef: RefObject<HTMLDivElement | null>;
  compact?: boolean;
  metrics: Metrics;
  tt: Translate;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { refBusy, chooseReferenceFile } = tracks;
  const addLabel = tt(refBusy ? 'inspector.reading-file' : 'arrange.add-reference');

  return (
    <div className="track-heads" data-compact={compact}>
      <div className="track-head ruler-head" style={{ height: metrics.ruler }}>
        <span className="track-label">{tt('arrange.ruler-title')}</span>
        {!compact && (
          <button
            className="btn subtle small output-open"
            type="button"
            aria-haspopup="dialog"
            onClick={() => dialog.current?.showModal()}
          >
            {tt('output.title')}
          </button>
        )}
      </div>
      {!compact && (
        <dialog ref={dialog} className="shortcut-help" aria-labelledby="output-title">
          <div className="command-body">
            <header>
              <h2 id="output-title">{tt('output.title')}</h2>
              <button
                type="button"
                className="command-close"
                aria-label={tt('commands.close')}
                onClick={() => dialog.current?.close()}
              >
                ×
              </button>
            </header>
            {playback.playing && (
              <button type="button" className="btn primary" onClick={playback.stopPlayback}>
                {tt('transport.stop')}
              </button>
            )}
            <OutputRouting mixer={mixer} references={references} tt={tt} />
          </div>
        </dialog>
      )}
      <MixerChannel
        source="click"
        label={tt('arrange.track.click')}
        title={tt('arrange.track.click-title')}
        height={metrics.click}
        compact={compact}
        mixer={mixer}
        playback={playback}
        tt={tt}
      />
      <MixerChannel
        source="cue"
        label={tt('arrange.track.cue')}
        title={tt('arrange.track.cue-title')}
        height={cueLaneHeight}
        compact={compact}
        mixer={mixer}
        playback={playback}
        tt={tt}
      />
      <div className="track-divider" style={{ height: DIVIDER_HEIGHT }} aria-hidden="true" />

      <div className="track-head ref-group-head" style={{ height: metrics.refGroup }}>
        <span className="track-label">
          <TrackIcon track="reference" />
          <span className="track-micro">{tt('arrange.track.reference')}</span>
        </span>
        <span className="ref-count">{references.length}</span>
      </div>

      <div
        className="ref-heads-scroll"
        ref={refHeadsScrollRef}
        onScroll={(event) => syncReferenceScroll(event.currentTarget, refLanesScrollRef.current)}
      >
        {references.map((track, index) => {
          const label = tt('arrange.track.reference-index', index + 1);
          return (
            <MixerChannel
              key={track.sha256}
              source={{ sha256: track.sha256 }}
              label={label}
              title={label + ' · ' + track.name}
              height={metrics.ref}
              compact={compact}
              mixer={mixer}
              playback={playback}
              tt={tt}
            />
          );
        })}
        {compact && references.length === 0 ? (
          <div
            className="track-head ref-ghost-head"
            style={{ height: metrics.ref }}
            aria-hidden="true"
          />
        ) : null}
      </div>
      {!compact && (
        <div className="ref-add-row">
          <button
            type="button"
            className="btn subtle small ref-add-btn"
            onClick={() => void chooseReferenceFile()}
            disabled={refBusy}
          >
            {addLabel}
          </button>
        </div>
      )}
    </div>
  );
}
