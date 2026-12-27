import type { Section } from '@/lib/types';
import type { Translate, Selection, SetSelection } from '../types';
import { CUE_ROW_STEP, type TrackLayout } from './trackLayout';
import type { Cues } from '../hooks/useCues';
import type { TrackDrag } from '../hooks/useTrackDrag';

export default function CueLane({
  sections,
  layout,
  selection,
  setSelection,
  hasAudio,
  drag,
  tt,
}: {
  sections: Section[];
  layout: TrackLayout;
  selection: Selection;
  setSelection: SetSelection;
  hasAudio: Cues['hasAudio'];
  drag: TrackDrag;
  tt: Translate;
}) {
  const { cueItems, cueLaneHeight } = layout;
  const { handleCuePointerDown, handleCuePointerMove, handleCuePointerEnd } = drag;

  return (
    <div
      className="arrange-lane cue-lane"
      style={{ height: cueLaneHeight }}
      aria-label={tt('inspector.cue')}
      onClick={(event) => {
        if (event.target === event.currentTarget) setSelection(null);
      }}
    >
      {cueItems.length === 0 ? <span className="lane-empty">{tt('arrange.cue-empty')}</span> : null}
      {cueItems.map((item) => {
        const cue = item.cue;
        const section = sections.find((entry) => entry.id === cue.sectionId);
        const ready = hasAudio(cue);
        const cueText = cue.text.trim() || tt('arrange.cue-empty-placeholder');
        const positionLabel = tt(
          'arrange.position-label',
          section?.name || tt('inspector.section'),
          cue.bar,
          cue.beat,
        );
        return (
          <button
            key={cue.id}
            type="button"
            className={`cue-block ${
              selection?.kind === 'cue' && selection.id === cue.id ? 'active' : ''
            } ${ready ? '' : 'pending'}`}
            style={{
              left: item.left,
              top: 3 + item.row * CUE_ROW_STEP,
              width: item.width,
            }}
            title={`${cueText} — ${positionLabel}`}
            aria-label={tt('arrange.cue-aria', cueText, positionLabel)}
            onFocus={() => setSelection({ kind: 'cue', id: cue.id })}
            data-history-drag
            onPointerDown={(event) => handleCuePointerDown(event, cue, item.time)}
            onPointerMove={handleCuePointerMove}
            onPointerUp={handleCuePointerEnd}
            onPointerCancel={handleCuePointerEnd}
          >
            <span className="cue-block-text">{cueText}</span>
            <span className="cue-block-meta">
              {cue.bar}.{cue.beat}
            </span>
          </button>
        );
      })}
    </div>
  );
}
