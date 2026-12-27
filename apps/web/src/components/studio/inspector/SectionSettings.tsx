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
      <SectionStepper
        field="bpm"
        value={selectedSection.bpm}
        onChange={(value, typing) => updateSection(selectedSection.id, { bpm: value }, typing)}
        tt={tt}
      />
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

      <SectionStepper
        field="bars"
        value={selectedSection.bars}
        onChange={(value, typing) => updateSection(selectedSection.id, { bars: value }, typing)}
        tt={tt}
      />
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

function SectionStepper({
  field,
  value,
  onChange,
  tt,
}: {
  field: 'bars' | 'bpm';
  value: number;
  onChange: (value: number, typing?: boolean) => void;
  tt: Translate;
}) {
  const bars = field === 'bars';
  const min = bars ? 1 : 30;
  const max = bars ? 999 : 320;
  const id = 'section-' + field;
  function change(raw: string) {
    const number = numberOr(raw, bars ? 4 : 120);
    onChange(Math.min(max, Math.max(min, bars ? Math.round(number) : number)), true);
  }
  return (
    <div className="field">
      <label htmlFor={id}>{tt('inspector.' + field)}</label>
      <div className="stepper">
        <input
          id={id}
          className="stepper-input"
          type="number"
          min={min}
          max={max}
          step={1}
          value={value}
          onChange={(event) => change(event.target.value)}
        />
        <div className="stepper-actions">
          <button
            type="button"
            className="stepper-btn"
            onClick={() => onChange(Math.max(min, value - 1))}
            aria-label={tt('inspector.' + field + '-decrease')}
          >
            −
          </button>
          <button
            type="button"
            className="stepper-btn"
            onClick={() => onChange(Math.min(max, value + 1))}
            aria-label={tt('inspector.' + field + '-increase')}
          >
            +
          </button>
        </div>
        <span className="stepper-unit">{bars ? tt('inspector.bar') : 'BPM'}</span>
      </div>
    </div>
  );
}
