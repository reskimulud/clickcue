import type { ReferenceTrack } from '@/lib/types';
import type { Translate } from '../types';
import { formatOffset, parseOffset } from '@/lib/format';
import { useText } from '@/components/hooks/useText';
import { UiIcon } from '../StudioIcons';
import InfoTooltip from '../InfoTooltip';
import { useLayoutEffect, useRef } from 'react';
import type { References } from '../hooks/useReferences';

export default function ReferenceInspector({
  selectedRef,
  tracks,
  tt,
}: {
  selectedRef: ReferenceTrack | undefined;
  tracks: References;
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
  const { locale } = useText();
  const refConnected = Boolean(selectedRef && refFiles[selectedRef.sha256]);
  const selectedRefOffset = selectedRef?.offset ?? 0;
  const choose = useRef<HTMLButtonElement>(null);
  const previous = useRef(selectedRef);
  useLayoutEffect(() => {
    if (previous.current && !selectedRef && document.activeElement === document.body) {
      choose.current?.focus();
    }
    previous.current = selectedRef;
  }, [selectedRef]);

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
                <span className="ref-file-name-text" title={selectedRef.name}>
                  {selectedRef.name}
                </span>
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
              className="btn danger small"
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
            ref={choose}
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
                  key={`${selectedRef.sha256}:${selectedRefOffset}:${locale}`}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  defaultValue={formatOffset(selectedRefOffset, locale)}
                  aria-label={tt('inspector.offset-label')}
                  onBlur={(event) => {
                    const parsed = parseOffset(event.target.value);
                    if (parsed === null) {
                      event.target.value = formatOffset(selectedRefOffset, locale);
                      return;
                    }
                    setReferenceOffset(selectedRef.sha256, parsed);
                    event.target.value = formatOffset(parsed, locale);
                  }}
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
    </>
  );
}
