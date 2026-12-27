import type { ReferenceTrack } from '@/lib/types';
import type { Translate } from '../types';
import { numberOr, rangeFill, safeGain, MAX_GAIN, MAX_REFERENCE_OFFSET } from '../controls';
import { SpeakerIcon, UiIcon } from '../StudioIcons';
import InfoTooltip from '../InfoTooltip';
import type { Mixer } from '../hooks/useMixer';
import type { References } from '../hooks/useReferences';

export default function ReferenceInspector({
  selectedRef,
  tracks,
  setReferenceGain,
  tt,
}: {
  selectedRef: ReferenceTrack | undefined;
  tracks: References;
  setReferenceGain: Mixer['setReferenceGain'];
  tt: Translate;
}) {
  const {
    refFiles,
    refBusy,
    linkReference,
    chooseReferenceFile,
    removeReference,
    setReferenceOffset,
    snapReference,
    setSnapReference,
  } = tracks;
  const refConnected = Boolean(selectedRef && refFiles[selectedRef.sha256]);
  const selectedRefOffset = selectedRef?.offset ?? 0;
  const selectedRefGain = safeGain(selectedRef?.gain, 0.7);

  return (
    <>
      <div className="inspector-title ref-card-head">
        <div>
          <span className="eyebrow">{tt('inspector.audio')}</span>
          <h2>{tt('inspector.local-reference')}</h2>
        </div>
        {selectedRef ? (
          <span className={`status-pill ${refConnected ? 'ok' : 'warn'}`}>
            <span className="status-dot" aria-hidden="true" />
            {refConnected
              ? tt('inspector.reference-connected')
              : tt('inspector.reference-disconnected')}
          </span>
        ) : null}
      </div>

      {selectedRef ? (
        <div className="ref-file-card">
          <div className="ref-file-main">
            <span className="ref-file-icon" aria-hidden="true">
              <UiIcon name="waveform" size={18} />
            </span>
            <div className="ref-file-text">
              <p className="ref-file-name">
                <span>{selectedRef.name}</span>
                <InfoTooltip
                  text={tt('inspector.reference-name', selectedRef.sha256.slice(0, 12))}
                  label={tt('tooltip.info')}
                />
              </p>
            </div>
          </div>
          <div className="ref-file-actions">
            {!refConnected ? (
              <button
                type="button"
                className="btn primary small ref-connect-btn"
                onClick={() => void linkReference(selectedRef.sha256)}
                disabled={refBusy}
              >
                <UiIcon name="link" size={14} />
                {refBusy ? tt('inspector.checking') : tt('inspector.connect-file')}
              </button>
            ) : null}
            <button
              type="button"
              className="btn subtle small"
              onClick={() => void chooseReferenceFile(selectedRef.sha256)}
              disabled={refBusy}
            >
              <UiIcon name="swap" size={14} />
              {tt('inspector.change-file')}
            </button>
            <button
              type="button"
              className="btn danger-soft small"
              onClick={() => removeReference(selectedRef.sha256)}
            >
              <UiIcon name="trash" size={14} />
              {tt('inspector.delete')}
            </button>
          </div>
        </div>
      ) : (
        <div className="ref-file-card ref-file-empty">
          <div className="ref-file-main">
            <span className="ref-file-icon" aria-hidden="true">
              <UiIcon name="waveform" size={18} />
            </span>
            <p className="ref-file-meta">{tt('inspector.no-backing-track')}</p>
          </div>
          <button
            type="button"
            className="btn primary small"
            onClick={() => void chooseReferenceFile()}
            disabled={refBusy}
          >
            {refBusy ? tt('inspector.reading-file') : tt('inspector.choose-reference')}
          </button>
        </div>
      )}

      {selectedRef ? (
        <>
          <div className="ref-control-group">
            <span className="group-label">
              {tt('inspector.offset-label')}
              <InfoTooltip text={tt('inspector.offset-note')} label={tt('tooltip.info')} />
            </span>
            <div className="offset-row">
              <button
                type="button"
                className="btn subtle small"
                onClick={() => setReferenceOffset(selectedRef.sha256, selectedRefOffset - 0.01)}
                aria-label={tt('inspector.offset-earlier')}
              >
                {tt('inspector.offset-minus')}
              </button>
              <span className="offset-input-wrap">
                <input
                  key={`${selectedRef.sha256}:${selectedRefOffset}`}
                  type="number"
                  min={-MAX_REFERENCE_OFFSET}
                  max={MAX_REFERENCE_OFFSET}
                  step={0.01}
                  defaultValue={Number(selectedRefOffset.toFixed(3))}
                  aria-label={tt('inspector.offset-label')}
                  onBlur={(event) =>
                    setReferenceOffset(
                      selectedRef.sha256,
                      numberOr(event.target.value, selectedRefOffset),
                    )
                  }
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
                <span className="offset-unit" aria-hidden="true">
                  {tt('inspector.offset-unit')}
                </span>
              </span>
              <button
                type="button"
                className="btn subtle small"
                onClick={() => setReferenceOffset(selectedRef.sha256, selectedRefOffset + 0.01)}
                aria-label={tt('inspector.offset-later')}
              >
                {tt('inspector.offset-plus')}
              </button>
              <button
                type="button"
                className="btn subtle small"
                onClick={() => setReferenceOffset(selectedRef.sha256, 0)}
              >
                {tt('inspector.offset-reset')}
              </button>
            </div>
          </div>

          <div className="check-row">
            <label className="check">
              <input
                type="checkbox"
                checked={snapReference}
                onChange={(event) => setSnapReference(event.target.checked)}
              />
              <span>{tt('inspector.snap')}</span>
            </label>
            <InfoTooltip text={tt('inspector.snap-hint')} label={tt('tooltip.info')} />
          </div>
        </>
      ) : null}

      {selectedRef ? (
        <div className="ref-volume">
          <span className="group-label">
            {tt('inspector.volume-label', Math.round(selectedRefGain * 100))}
          </span>
          <div className="volume-row">
            <span className="volume-icon" aria-hidden="true">
              <SpeakerIcon muted={false} />
            </span>
            <input
              data-history-drag
              type="range"
              className="volume-range"
              min={0}
              max={MAX_GAIN}
              step={0.05}
              value={selectedRefGain}
              onChange={(event) => setReferenceGain(selectedRef.sha256, Number(event.target.value))}
              aria-label={tt('inspector.volume-aria')}
              style={rangeFill(selectedRefGain, 0, MAX_GAIN)}
            />
            <span className="volume-value">{Math.round(selectedRefGain * 100)}%</span>
          </div>
        </div>
      ) : null}
    </>
  );
}
