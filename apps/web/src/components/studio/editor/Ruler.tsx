import { ariaShortcut } from '@/lib/editorCommands';
import type { Timeline } from '@/lib/timeline';
import type { Translate, Selection, SetSelection } from '../types';
import type { trackMetrics } from './trackLayout';
type Metrics = ReturnType<typeof trackMetrics>;
import type { Playback } from '../hooks/usePlayback';
import type { TrackDrag } from '../hooks/useTrackDrag';

export default function Ruler({
  rehearsal: { snap, bounds, loop },
  timeline,
  selection,
  setSelection,
  pxPerSecond,
  handleRulerClick,
  metrics,
  tt,
}: {
  rehearsal: Playback['rehearsal'];
  timeline: Timeline;
  selection: Selection;
  setSelection: SetSelection;
  pxPerSecond: number;
  handleRulerClick: TrackDrag['handleRulerClick'];
  metrics: Metrics;
  tt: Translate;
}) {
  return (
    <>
      <div
        className="arrange-ruler"
        style={{ height: metrics.ruler }}
        onClick={handleRulerClick}
        title={tt('arrange.ruler-click')}
      >
        {bounds && (
          <div
            aria-hidden="true"
            className={loop ? 'loop-range active' : 'loop-range'}
            style={{
              left: bounds.start * pxPerSecond,
              width: (bounds.end - bounds.start) * pxPerSecond,
            }}
          />
        )}
        {timeline.spans.map((span, index) => {
          const left = span.start * pxPerSecond;
          const width = Math.max(1, span.duration * pxPerSecond);
          const barWidth = span.section.beatsPerBar * span.beatDuration * pxPerSecond;
          const step = barWidth >= 24 ? 1 : Math.max(1, Math.ceil(24 / Math.max(barWidth, 1)));
          const bars: number[] = [];
          for (let bar = 1; bar <= span.section.bars; bar += step) bars.push(bar);
          return (
            <div
              key={span.section.id}
              className={`ruler-section ${
                selection?.kind === 'section' && selection.id === span.section.id ? 'active' : ''
              }`}
              style={{ left, width }}
            >
              <button
                type="button"
                className="ruler-section-name"
                data-section-id={span.section.id}
                aria-keyshortcuts={ariaShortcut('menu')}
                onClick={(event) => {
                  // Pointer clicks bubble to the ruler for precise seeking.
                  if (event.detail !== 0) return;
                  event.stopPropagation();
                  setSelection({ kind: 'section', id: span.section.id });
                }}
              >
                {index + 1}. {span.section.name || tt('inspector.section')}
              </button>
              {bars.map((bar) => (
                <span key={bar} className="ruler-bar-label" style={{ left: (bar - 1) * barWidth }}>
                  {bar}
                </span>
              ))}
            </div>
          );
        })}
      </div>

      <div
        className="arrange-lane click-lane"
        role="img"
        style={{ height: metrics.click }}
        aria-label={tt('aria.click-pattern')}
      >
        {timeline.spans.map((span) => {
          const beatWidth = span.beatDuration * pxPerSecond;
          const barWidth = span.section.beatsPerBar * beatWidth;
          const layers = ['linear-gradient(to right, rgba(236,72,153,.95) 0 2px, transparent 2px)'];
          const sizes = [`${Math.max(1, barWidth)}px 82%`];
          if (beatWidth >= 3) {
            layers.push(
              'linear-gradient(to right, rgba(147,197,253,.6) 0 1.5px, transparent 1.5px)',
            );
            sizes.push(`${beatWidth}px 50%`);
          }
          if ((snap === 'half' || span.section.subdivision === 2) && beatWidth / 2 >= 3) {
            layers.push('linear-gradient(to right, rgba(148,163,184,.45) 0 1px, transparent 1px)');
            sizes.push(`${beatWidth / 2}px 28%`);
          }
          return (
            <div
              key={span.section.id}
              className="click-section"
              style={{
                left: span.start * pxPerSecond,
                width: Math.max(1, span.duration * pxPerSecond),
                backgroundImage: layers.join(','),
                backgroundSize: sizes.join(','),
              }}
            />
          );
        })}
      </div>
    </>
  );
}
