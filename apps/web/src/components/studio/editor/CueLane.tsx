import { formatBeat } from '@/lib/timeline';
import { useId } from 'react';
import type { Section } from '@/lib/types';
import type { Translate } from '../types';
import type { CueCommands } from '../hooks/useCueClipboard';
import type { TrackLayout } from './trackLayout';
import type { Cues } from '../hooks/useCues';
import type { TrackDrag } from '../hooks/useTrackDrag';

export default function CueLane({
  sections,
  layout,
  commands,
  hasAudio,
  drag,
  tt,
}: {
  sections: Section[];
  layout: TrackLayout;
  commands: CueCommands;
  hasAudio: Cues['hasAudio'];
  drag: TrackDrag;
  tt: Translate;
}) {
  const prefix = useId();
  const { cueItems, cueLaneHeight } = layout;
  const { handleCuePointerDown, handleCuePointerMove, handleCuePointerEnd } = drag;

  return (
    <div
      className={commands.selecting ? 'arrange-lane cue-lane selecting' : 'arrange-lane cue-lane'}
      style={{ height: cueLaneHeight }}
      aria-label={tt('inspector.cue')}
      onClick={(event) => {
        if (event.target === event.currentTarget) commands.run('clear');
      }}
    >
      {cueItems.length === 0 ? <span className="lane-empty">{tt('arrange.cue-empty')}</span> : null}
      {cueItems.map((item, index) => {
        const descriptionId = prefix + index;
        const cue = item.cue;
        const section = sections.find((entry) => entry.id === cue.sectionId);
        const ready = hasAudio(cue);
        const cueText = cue.text.trim() || tt('arrange.cue-empty-placeholder');
        const positionLabel = tt(
          'arrange.position-label',
          section?.name || tt('inspector.section'),
          cue.bar,
          formatBeat(cue),
        );
        return (
          <button
            key={cue.id}
            data-cue-id={cue.id}
            type="button"
            className={`cue-block ${
              commands.selected.has(cue.id) ? 'active' : ''
            } ${ready ? '' : 'pending'}`}
            style={{
              left: item.left,
              top: layout.cueInset + item.row * layout.metrics.rowStep,
              width: item.width,
            }}
            title={`${cueText} — ${positionLabel}`}
            aria-describedby={descriptionId}
            aria-pressed={commands.selected.has(cue.id)}
            data-history-drag={commands.selecting ? undefined : true}
            onPointerDown={(event) => {
              if (commands.selecting || event.shiftKey || event.ctrlKey || event.metaKey) return;
              handleCuePointerDown(event, cue, item.time);
            }}
            onClick={(event) => {
              if (
                commands.selecting ||
                event.shiftKey ||
                event.ctrlKey ||
                event.metaKey ||
                event.detail === 0
              ) {
                commands.pick(cue.id, event.shiftKey, event.ctrlKey || event.metaKey);
              }
            }}
            onKeyDown={(event) => {
              if (
                (event.key === 'Enter' || event.code === 'Space') &&
                (event.shiftKey || event.ctrlKey || event.metaKey)
              ) {
                event.preventDefault();
                if (!event.repeat)
                  commands.pick(cue.id, event.shiftKey, event.ctrlKey || event.metaKey);
              }
            }}
            onPointerMove={handleCuePointerMove}
            onPointerUp={handleCuePointerEnd}
            onPointerCancel={handleCuePointerEnd}
          >
            <span className="cue-block-text">{cueText}</span>
            <span className="cue-block-meta">
              {cue.bar}.{formatBeat(cue)}
            </span>
            <span hidden id={descriptionId}>
              {positionLabel}
            </span>
          </button>
        );
      })}
    </div>
  );
}
