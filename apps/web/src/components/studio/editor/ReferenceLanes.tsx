import type { RefObject } from 'react';
import type { ReferenceTrack } from '@/lib/types';
import { syncReferenceScroll } from '@/lib/referenceScroll';
import type { Translate, Selection, SetSelection } from '../types';
import type { trackMetrics } from './trackLayout';
type Metrics = ReturnType<typeof trackMetrics>;
import Waveform from './Waveform';
import type { TrackDrag } from '../hooks/useTrackDrag';
import type { Waveforms } from '../hooks/useWaveforms';

export default function ReferenceLanes({
  references,
  refFiles,
  peaks,
  pxPerSecond,
  selection,
  setSelection,
  drag,
  refHeadsScrollRef,
  refLanesScrollRef,
  metrics,
  tt,
}: {
  references: ReferenceTrack[];
  refFiles: Record<string, File>;
  peaks: Waveforms;
  pxPerSecond: number;
  selection: Selection;
  setSelection: SetSelection;
  drag: TrackDrag;
  refHeadsScrollRef: RefObject<HTMLDivElement | null>;
  refLanesScrollRef: RefObject<HTMLDivElement | null>;
  metrics: Metrics;
  tt: Translate;
}) {
  const { waveforms, waveformBusy } = peaks;
  const { handleRefPointerDown, handleRefPointerMove, handleRefPointerEnd } = drag;

  return (
    <div
      className="ref-lanes-scroll"
      ref={refLanesScrollRef}
      onScroll={(event) => syncReferenceScroll(event.currentTarget, refHeadsScrollRef.current)}
    >
      {references.length === 0 ? (
        <div
          className="arrange-lane ref-lane"
          style={{ height: metrics.ref }}
          aria-label={tt('aria.reference-audio')}
        >
          <button
            type="button"
            className={`lane-empty-btn ${selection?.kind === 'reference' ? 'active' : ''}`}
            onClick={() => setSelection({ kind: 'reference', id: null })}
          >
            {tt('arrange.reference-empty')}
          </button>
        </div>
      ) : null}

      {references.map((track) => {
        const waveformForRef = waveforms[track.sha256] ?? null;
        const file = refFiles[track.sha256];
        const active = selection?.kind === 'reference' && selection.id === track.sha256;
        return (
          <div
            key={track.sha256}
            className="arrange-lane ref-lane"
            style={{ height: metrics.ref }}
            aria-label={tt('aria.reference-audio')}
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setSelection({ kind: 'reference', id: track.sha256 });
              }
            }}
          >
            {file ? (
              <button
                type="button"
                className={`ref-block ${active ? 'active' : ''}`}
                style={{
                  left: track.offset * pxPerSecond,
                  width: waveformForRef ? Math.max(24, waveformForRef.duration * pxPerSecond) : 220,
                }}
                title={tt('aria.reference-block-title')}
                aria-label={tt('aria.reference-block', track.name)}
                onFocus={() => setSelection({ kind: 'reference', id: track.sha256 })}
                data-history-drag
                onPointerDown={(event) => handleRefPointerDown(event, track)}
                onPointerMove={handleRefPointerMove}
                onPointerUp={handleRefPointerEnd}
                onPointerCancel={handleRefPointerEnd}
              >
                {waveformForRef ? (
                  <Waveform peaks={waveformForRef.peaks} />
                ) : (
                  <span className="ref-placeholder">
                    {waveformBusy[track.sha256]
                      ? tt('arrange.reading-waveform')
                      : tt('arrange.waveform-unavailable')}
                  </span>
                )}
                <span className="ref-block-label">{track.name}</span>
              </button>
            ) : (
              <button
                type="button"
                className={`lane-empty-btn ${active ? 'active' : ''}`}
                onClick={() => setSelection({ kind: 'reference', id: track.sha256 })}
              >
                {tt('aria.reference-unconnected')}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
