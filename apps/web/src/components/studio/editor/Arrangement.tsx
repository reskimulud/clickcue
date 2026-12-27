import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import type { Song } from '@/lib/types';
import type { Timeline } from '@/lib/timeline';
import type { Translate } from '../types';
import type { EditorState } from '../hooks/useEditor';
import {
  RULER_HEIGHT,
  DIVIDER_HEIGHT,
  REF_GROUP_HEIGHT,
  REF_LANE_HEIGHT,
  getTrackLayout,
} from './trackLayout';
import LevelMeter from './LevelMeter';
import type { CueCommands } from '../hooks/useCueClipboard';
import CueSelectionToolbar from './CueSelectionToolbar';
import Transport from './Transport';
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
  tt: Translate;
}) {
  const { selection, setSelection, pxPerSecond, setPxPerSecond } = editor;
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
  const layout = useMemo(
    () =>
      getTrackLayout(timeline, references, peaks.waveforms, cueDurations, pxPerSecond, placeholder),
    [timeline, references, peaks.waveforms, cueDurations, pxPerSecond, placeholder],
  );
  const { fixedTrackHeight, refListHeight, contentWidth, cueLaneHeight } = layout;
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
      <Transport
        song={song}
        playback={playback}
        cues={cues}
        timeline={timeline}
        pxPerSecond={pxPerSecond}
        setPxPerSecond={setPxPerSecond}
        tt={tt}
      />
      {(song.cues.length > 0 || commands.canPaste || commands.selecting) && (
        <CueSelectionToolbar commands={commands} tt={tt} />
      )}
      <div
        className="arrange-grid"
        style={
          {
            '--fixed-track-height': `${fixedTrackHeight}px`,
            '--ref-lane-height': `${REF_LANE_HEIGHT}px`,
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
              tt={tt}
            />
            <CueLane
              sections={song.sections}
              layout={layout}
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
            <div style={{ height: REF_GROUP_HEIGHT }} aria-hidden="true" />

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
              tt={tt}
            />
            <div className="playhead" style={{ left: playheadLeft }} aria-hidden="true" />
          </div>
        </div>

        <div className="master-meter" aria-label={tt('aria.master-level')}>
          <div className="master-head" style={{ height: RULER_HEIGHT }}>
            {tt('arrange.master-db')}
          </div>
          <div className="master-body">
            <LevelMeter
              engineRef={engineRef}
              source="master"
              active={playback.status === 'playing'}
              vertical
            />
            <div className="master-scale" aria-hidden="true">
              <span>0</span>
              <span>−12</span>
              <span>−24</span>
              <span>−48</span>
              <span>−60</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
