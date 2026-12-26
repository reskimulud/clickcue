import type { Section } from '@/lib/types';
import type { Translate } from '../types';
import { numberOr } from '../controls';
import type { Sections } from '../hooks/useSections';

const BAR_OPTIONS = [2, 3, 4, 5, 6, 7, 9, 12];

export default function SectionSettings({
  selectedSection,
  updateSection,
  tt,
}: {
  selectedSection: Section;
  updateSection: Sections['updateSection'];
  tt: Translate;
}) {
  return (
    <div className="section-settings-grid">
      <div className="field">
        <label htmlFor="section-bpm">{tt('inspector.bpm')}</label>
        <div className="stepper">
          <input
            id="section-bpm"
            className="stepper-input"
            type="number"
            min={30}
            max={320}
            step={1}
            value={selectedSection.bpm}
            onChange={(event) =>
              updateSection(selectedSection.id, {
                bpm: Math.min(320, Math.max(30, numberOr(event.target.value, 120))),
              })
            }
          />
          <div className="stepper-actions">
            <button
              type="button"
              className="stepper-btn"
              onClick={() =>
                updateSection(selectedSection.id, {
                  bpm: Math.max(30, selectedSection.bpm - 1),
                })
              }
              aria-label={tt('inspector.bpm-decrease')}
            >
              −
            </button>
            <button
              type="button"
              className="stepper-btn"
              onClick={() =>
                updateSection(selectedSection.id, {
                  bpm: Math.min(320, selectedSection.bpm + 1),
                })
              }
              aria-label={tt('inspector.bpm-increase')}
            >
              +
            </button>
          </div>
          <span className="stepper-unit">BPM</span>
        </div>
      </div>

      <div className="field">
        <span>{tt('inspector.time-signature')}</span>
        <div className="birama-control">
          <span className="birama-select">
            <select
              value={selectedSection.beatsPerBar}
              onChange={(event) =>
                updateSection(selectedSection.id, {
                  beatsPerBar: numberOr(event.target.value, 4),
                })
              }
              aria-label={tt('inspector.time-signature-numerator')}
            >
              {BAR_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </span>
          <span className="birama-slash" aria-hidden="true">
            /
          </span>
          <span className="birama-select">
            <select
              value={selectedSection.beatUnit}
              onChange={(event) =>
                updateSection(selectedSection.id, {
                  beatUnit: numberOr(event.target.value, 4),
                })
              }
              aria-label={tt('inspector.time-signature-denominator')}
            >
              <option value={4}>4</option>
              <option value={8}>8</option>
            </select>
          </span>
        </div>
      </div>

      <div className="field">
        <label htmlFor="section-bars">{tt('inspector.bars')}</label>
        <div className="stepper">
          <input
            id="section-bars"
            className="stepper-input"
            type="number"
            min={1}
            max={999}
            step={1}
            value={selectedSection.bars}
            onChange={(event) =>
              updateSection(selectedSection.id, {
                bars: Math.min(999, Math.max(1, Math.round(numberOr(event.target.value, 4)))),
              })
            }
          />
          <div className="stepper-actions">
            <button
              type="button"
              className="stepper-btn"
              onClick={() =>
                updateSection(selectedSection.id, {
                  bars: Math.max(1, selectedSection.bars - 1),
                })
              }
              aria-label={tt('inspector.bars-decrease')}
            >
              −
            </button>
            <button
              type="button"
              className="stepper-btn"
              onClick={() =>
                updateSection(selectedSection.id, {
                  bars: Math.min(999, selectedSection.bars + 1),
                })
              }
              aria-label={tt('inspector.bars-increase')}
            >
              +
            </button>
          </div>
          <span className="stepper-unit">{tt('inspector.bar')}</span>
        </div>
      </div>

      <div className="field">
        <label htmlFor="section-subdivision">{tt('inspector.subdivision')}</label>
        <select
          id="section-subdivision"
          value={selectedSection.subdivision}
          onChange={(event) =>
            updateSection(selectedSection.id, {
              subdivision: numberOr(event.target.value, 1) === 2 ? 2 : 1,
            })
          }
        >
          <option value={1}>{tt('inspector.subdivision-1')}</option>
          <option value={2}>{tt('inspector.subdivision-2')}</option>
        </select>
      </div>
    </div>
  );
}
