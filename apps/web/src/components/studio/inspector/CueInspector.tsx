import { formatBeat } from '@/lib/timeline';
import { useCommands } from '../editor/EditorCommands';
import { MAX_CUE_CHARS, TICKS_PER_BEAT, type Cue, type Section } from '@/lib/types';
import type { Translate } from '../types';
import { numberOr, rangeFill } from '../controls';
import { UiIcon } from '../StudioIcons';
import type { Cues } from '../hooks/useCues';

const LANGUAGE_OPTIONS = [
  { value: 'id-ID', label: 'Indonesia (id-ID)' },
  { value: 'en-US', label: 'English US (en-US)' },
  { value: 'en-GB', label: 'English UK (en-GB)' },
];

export default function CueInspector({
  selectedCue,
  broken,
  sections,
  cues,
  tt,
}: {
  selectedCue: Cue;
  broken: boolean;
  sections: Section[];
  cues: Cues;
  tt: Translate;
}) {
  const { run } = useCommands();
  const { hasAudio, rendering, previewingId, generateCue, previewCue, updateCue } = cues;
  const selectedCueSection = sections.find((section) => section.id === selectedCue.sectionId);

  return (
    <>
      <div className="inspector-title">
        <div>
          <span className="eyebrow">{tt('inspector.cue')}</span>
          <h2>
            {tt(
              'inspector.cue-position',
              selectedCueSection?.name || tt('inspector.section'),
              selectedCue.bar,
              formatBeat(selectedCue),
            )}
          </h2>
        </div>
        <span className={`pill ${!broken && hasAudio(selectedCue) ? 'ok' : 'warn'}`}>
          {broken
            ? tt('check.failed')
            : hasAudio(selectedCue)
              ? tt('inspector.audio-ready')
              : tt('inspector.not-rendered')}
        </span>
      </div>

      <div className="inspector-fields cue-time-fields">
        <label className="field">
          <span>{tt('inspector.section')}</span>
          <select
            value={selectedCue.sectionId}
            onChange={(event) =>
              updateCue(selectedCue.id, {
                sectionId: event.target.value,
                bar: 1,
                beat: 1,
                tick: 0,
              })
            }
          >
            {sections.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name || tt('notify.section-empty-name')}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{tt('inspector.bar')}</span>
          <input
            type="number"
            min={1}
            max={selectedCueSection?.bars ?? 1}
            value={selectedCue.bar}
            onChange={(event) =>
              updateCue(selectedCue.id, {
                bar: Math.min(
                  selectedCueSection?.bars ?? 1,
                  Math.max(1, Math.round(numberOr(event.target.value, 1))),
                ),
              })
            }
          />
        </label>
        <label className="field">
          <span>{tt('inspector.beat')}</span>
          <input
            type="number"
            min={1}
            max={selectedCueSection?.beatsPerBar ?? 4}
            value={selectedCue.beat}
            onChange={(event) =>
              updateCue(selectedCue.id, {
                beat: Math.min(
                  selectedCueSection?.beatsPerBar ?? 4,
                  Math.max(1, Math.round(numberOr(event.target.value, 1))),
                ),
              })
            }
          />
        </label>
        <label className="field">
          <span>{tt('rehearsal.tick')}</span>
          <input
            type="number"
            min={0}
            max={TICKS_PER_BEAT - 1}
            value={selectedCue.tick ?? 0}
            onChange={(event) =>
              updateCue(selectedCue.id, {
                tick: Math.min(
                  TICKS_PER_BEAT - 1,
                  Math.max(0, Math.round(numberOr(event.target.value, 0))),
                ),
              })
            }
          />
        </label>
      </div>

      <label className="field">
        <span>{tt('inspector.cue-text', selectedCue.text.length, MAX_CUE_CHARS)}</span>
        <textarea
          rows={3}
          value={selectedCue.text}
          maxLength={MAX_CUE_CHARS}
          placeholder={tt('inspector.cue-placeholder')}
          onChange={(event) => updateCue(selectedCue.id, { text: event.target.value })}
        />
      </label>

      <div className="inspector-actions">
        <button
          type="button"
          className="btn primary small"
          data-cue-generate
          onClick={() => void generateCue(selectedCue, broken)}
          disabled={rendering !== null || !selectedCue.text.trim()}
        >
          {tt(broken ? 'check.repair' : 'inspector.generate')}
        </button>
        <button
          type="button"
          className="btn subtle small"
          onClick={() => previewCue(selectedCue)}
          disabled={broken || !hasAudio(selectedCue)}
        >
          {previewingId === selectedCue.id ? tt('inspector.playing') : tt('inspector.play-cue')}
        </button>
        <button type="button" className="btn danger-soft small" onClick={() => run('delete')}>
          <UiIcon name="trash" size={14} />
          {tt('inspector.delete-cue')}
        </button>
      </div>

      <details className="cue-adv">
        <summary>{tt('inspector.advanced')}</summary>
        <div className="cue-adv-grid">
          <label className="field">
            <span>{tt('inspector.language')}</span>
            <select
              value={selectedCue.languageCode}
              onChange={(event) => updateCue(selectedCue.id, { languageCode: event.target.value })}
            >
              {LANGUAGE_OPTIONS.some(
                (option) => option.value === selectedCue.languageCode,
              ) ? null : (
                <option value={selectedCue.languageCode}>{selectedCue.languageCode}</option>
              )}
              {LANGUAGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{tt('inspector.voice')}</span>
            <input
              value={selectedCue.voice}
              placeholder={tt('inspector.voice-placeholder')}
              onChange={(event) => updateCue(selectedCue.id, { voice: event.target.value })}
            />
          </label>
          <label className="field">
            <span>{tt('inspector.speed', selectedCue.speakingRate.toFixed(2))}</span>
            <input
              type="number"
              min={0.5}
              max={1.5}
              step={0.05}
              value={selectedCue.speakingRate}
              onChange={(event) =>
                updateCue(selectedCue.id, {
                  speakingRate: Math.min(1.5, Math.max(0.5, numberOr(event.target.value, 1))),
                })
              }
            />
          </label>
          <label className="field">
            <span>{tt('inspector.volume', Math.round(selectedCue.gain * 100))}</span>
            <input
              data-history-drag
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={selectedCue.gain}
              style={rangeFill(selectedCue.gain, 0, 1.5)}
              onChange={(event) =>
                updateCue(selectedCue.id, {
                  gain: numberOr(event.target.value, 1),
                })
              }
            />
          </label>
          <label className="field">
            <span>
              {tt('inspector.pan')} (
              {selectedCue.pan === 0
                ? tt('inspector.pan-center')
                : selectedCue.pan < 0
                  ? tt('inspector.pan-left', Math.round(Math.abs(selectedCue.pan) * 100))
                  : tt('inspector.pan-right', Math.round(selectedCue.pan * 100))}
              )
            </span>
            <input
              data-history-drag
              type="range"
              min={-1}
              max={1}
              step={0.1}
              value={selectedCue.pan}
              style={rangeFill(selectedCue.pan, -1, 1)}
              onChange={(event) =>
                updateCue(selectedCue.id, {
                  pan: numberOr(event.target.value, 0),
                })
              }
            />
          </label>
        </div>
      </details>
    </>
  );
}
