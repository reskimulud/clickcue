import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import type { Song } from '@/lib/types';
import type { Timeline } from '@/lib/timeline';
import type { Translate } from '../types';
import type { EditorState } from '../hooks/useEditor';
import { DIVIDER_HEIGHT, getTrackLayout } from './trackLayout';
import MasterMeter from './MasterMeter';
import type { StudioLayoutKind } from '../hooks/useStudioLayout';
import type { CueCommands } from '../hooks/useCueClipboard';
import TrackHeads from './TrackHeads';
import Ruler from './Ruler';
import CueLane from './CueLane';
import ReferenceLanes from './ReferenceLanes';
import type { Mixer } from '../hooks/useMixer';
import type { Cues } from '../hooks/useCues';
import type { Playback } from '../hooks/usePlayback';
import type { References } from '../hooks/useReferences';
import { useTrackDrag } from '../hooks/useTrackDrag';

export default function Arrangement({
  commands,
  song,
  timeline,
  editor,
  playback,
  mixer,
  tracks,
  cues,
  layout,
  tt,
}: {
  commands: CueCommands;
  song: Song;
  timeline: Timeline;
  editor: EditorState;
  playback: Playback;
  mixer: Mixer;
  tracks: References;
  cues: Cues;
  layout: StudioLayoutKind;
  tt: Translate;
}) {
  const compact = layout !== 'wide' && layout !== 'compact';
  const { selection, setSelection, pxPerSecond } = editor;
  const { peaks } = tracks;
  const { cueDurations } = cues;
  const arrangeScrollRef = useRef<HTMLDivElement | null>(null);
  const refHeadsScrollRef = useRef<HTMLDivElement | null>(null);
  const refLanesScrollRef = useRef<HTMLDivElement | null>(null);

  const { engineRef, playing, playhead } = playback;
  const { references } = song;
  const drag = useTrackDrag(timeline, pxPerSecond, setSelection, playback, cues, tracks);
  const playheadLeft = Math.min(playhead, timeline.duration) * pxPerSecond;
  const placeholder = tt('arrange.cue-empty-placeholder');
  const trackLayout = useMemo(
    () =>
      getTrackLayout(
        timeline,
        references,
        peaks.waveforms,
        cueDurations,
        pxPerSecond,
        placeholder,
        layout,
      ),
    [timeline, references, peaks.waveforms, cueDurations, pxPerSecond, placeholder, layout],
  );
  const { fixedTrackHeight, refListHeight, contentWidth, cueLaneHeight, metrics } = trackLayout;
  useEffect(() => {
    if (!playing) return;
    const el = arrangeScrollRef.current;
    if (!el) return;
    const x = playhead * pxPerSecond;
    if (x < el.scrollLeft + 32 || x > el.scrollLeft + el.clientWidth - 48) {
      el.scrollLeft = Math.max(0, x - el.clientWidth * 0.25);
    }
  }, [playing, playhead, pxPerSecond]);

  return (
    <section className="panel arrange-panel" aria-label={tt('aria.arrangement')}>
      <div
        className="arrange-grid"
        data-layout={layout}
        style={
          {
            '--fixed-track-height': `${fixedTrackHeight}px`,
            '--ref-lane-height': `${metrics.ref}px`,
            '--ref-list-height': `${refListHeight}px`,
          } as CSSProperties
        }
      >
        <TrackHeads
          references={references}
          playback={playback}
          mixer={mixer}
          tracks={tracks}
          cueLaneHeight={cueLaneHeight}
          refHeadsScrollRef={refHeadsScrollRef}
          refLanesScrollRef={refLanesScrollRef}
          compact={compact}
          metrics={metrics}
          tt={tt}
        />
        <div className="arrange-scroll" ref={arrangeScrollRef}>
          <div className="arrange-content" style={{ width: contentWidth }}>
            <Ruler
              rehearsal={playback.rehearsal}
              setSelection={setSelection}
              timeline={timeline}
              selection={selection}
              pxPerSecond={pxPerSecond}
              handleRulerClick={drag.handleRulerClick}
              metrics={metrics}
              tt={tt}
            />
            <CueLane
              sections={song.sections}
              layout={trackLayout}
              commands={commands}
              hasAudio={cues.hasAudio}
              drag={drag}
              tt={tt}
            />
            <div
              className="arrange-divider"
              style={{ height: DIVIDER_HEIGHT }}
              aria-hidden="true"
            />
            <div style={{ height: metrics.refGroup }} aria-hidden="true" />

            <ReferenceLanes
              references={references}
              refFiles={tracks.refFiles}
              peaks={peaks}
              pxPerSecond={pxPerSecond}
              selection={selection}
              setSelection={setSelection}
              drag={drag}
              refHeadsScrollRef={refHeadsScrollRef}
              refLanesScrollRef={refLanesScrollRef}
              metrics={metrics}
              tt={tt}
            />
            <div className="playhead" style={{ left: playheadLeft }} aria-hidden="true" />
          </div>
        </div>

        {!compact && (
          <MasterMeter engineRef={engineRef} active={playback.status === 'playing'} tt={tt} />
        )}
      </div>
    </section>
  );
}
