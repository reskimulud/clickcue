import type { RefObject } from 'react';
import type { ReferenceTrack } from '@/lib/types';
import { syncReferenceScroll } from '@/lib/referenceScroll';
import type { Translate } from '../types';
import { rangeFill, safeGain, MAX_GAIN } from '../controls';
import { TrackIcon, SpeakerIcon } from '../icons';
import {
  RULER_HEIGHT,
  CLICK_LANE_HEIGHT,
  DIVIDER_HEIGHT,
  REF_GROUP_HEIGHT,
  REF_ADD_HEIGHT,
  REF_LANE_HEIGHT,
} from './layout';
import LevelMeter from './LevelMeter';
import type { Mixer } from '../hooks/useMixer';
import type { Playback } from '../hooks/usePlayback';
import type { References } from '../hooks/useReferences';

export default function TrackHeads({
  references,
  playback,
  mixer,
  tracks,
  cueLaneHeight,
  refHeadsScrollRef,
  refLanesScrollRef,
  tt,
}: {
  references: ReferenceTrack[];
  playback: Playback;
  mixer: Mixer;
  tracks: References;
  cueLaneHeight: number;
  refHeadsScrollRef: RefObject<HTMLDivElement | null>;
  refLanesScrollRef: RefObject<HTMLDivElement | null>;
  tt: Translate;
}) {
  const { engineRef, playing } = playback;
  const { mix, muted, setTrackGain, setReferenceGain, toggleMute, toggleReferenceMute } = mixer;
  const { refBusy, chooseReferenceFile } = tracks;

  return (
    <div className="track-heads">
      <div className="track-head ruler-head" style={{ height: RULER_HEIGHT }}>
        <span className="track-label">{tt('arrange.ruler-title')}</span>
      </div>
      {(
        [
          {
            name: 'click',
            label: tt('arrange.track.click'),
            title: tt('arrange.track.click-title'),
            height: CLICK_LANE_HEIGHT,
          },
          {
            name: 'cue',
            label: tt('arrange.track.cue'),
            title: tt('arrange.track.cue-title'),
            height: cueLaneHeight,
          },
        ] as const
      ).map((track) => {
        const gain = track.name === 'click' ? mix.clickGain : mix.cueGain;
        const isMuted = Boolean(muted[track.name]);
        const muteLabel = `${isMuted ? tt('arrange.unmute') : tt('arrange.mute')} ${track.title}`;
        const volumeLabel = tt('arrange.volume', track.title, Math.round(gain * 100));
        return (
          <div
            key={track.name}
            className={`track-head track-head-mix track-head-${track.name} ${isMuted ? 'is-muted' : ''}`}
            style={{ height: track.height }}
            title={track.title}
          >
            <span className="track-label" aria-hidden="true">
              <TrackIcon track={track.name} />
              <span className="track-micro">{track.label}</span>
            </span>
            <button
              type="button"
              className="mute-btn"
              onClick={() => toggleMute(track.name)}
              aria-pressed={isMuted}
              aria-label={muteLabel}
              title={muteLabel}
            >
              <SpeakerIcon muted={isMuted} />
            </button>
            <input
              type="range"
              className="track-gain"
              min={0}
              max={MAX_GAIN}
              step={0.05}
              value={gain}
              style={rangeFill(gain, 0, MAX_GAIN)}
              onChange={(event) => setTrackGain(track.name, Number(event.target.value))}
              aria-label={volumeLabel}
              title={volumeLabel}
            />
            <LevelMeter engineRef={engineRef} source={track.name} active={playing} />
          </div>
        );
      })}

      <div className="track-divider" style={{ height: DIVIDER_HEIGHT }} aria-hidden="true" />

      <div className="track-head ref-group-head" style={{ height: REF_GROUP_HEIGHT }}>
        <span className="track-label">
          <TrackIcon track="reference" />
          <span className="track-micro">{tt('arrange.track.reference')}</span>
        </span>
        <span className="ref-count">{references.length}</span>
      </div>

      <div
        className="ref-heads-scroll"
        ref={refHeadsScrollRef}
        onScroll={(event) => syncReferenceScroll(event.currentTarget, refLanesScrollRef.current)}
      >
        {references.map((track, index) => {
          const gain = safeGain(track.gain, 0.7);
          const isMuted = Boolean(muted.references[track.sha256]);
          const title = `${tt('arrange.track.reference-index', index + 1)} · ${track.name}`;
          const muteLabel = `${isMuted ? tt('arrange.unmute') : tt('arrange.mute')} ${title}`;
          const volumeLabel = tt('arrange.volume', title, Math.round(gain * 100));
          return (
            <div
              key={track.sha256}
              className={`track-head track-head-mix ref-track-head ${isMuted ? 'is-muted' : ''}`}
              style={{ height: REF_LANE_HEIGHT }}
              title={title}
            >
              <span className="track-label" aria-hidden="true">
                <TrackIcon track="reference" />
                <span className="track-micro">
                  {tt('arrange.track.reference-index', index + 1)}
                </span>
              </span>
              <button
                type="button"
                className="mute-btn"
                onClick={() => toggleReferenceMute(track.sha256)}
                aria-pressed={isMuted}
                aria-label={muteLabel}
                title={muteLabel}
              >
                <SpeakerIcon muted={isMuted} />
              </button>
              <input
                type="range"
                className="track-gain"
                min={0}
                max={MAX_GAIN}
                step={0.05}
                value={gain}
                style={rangeFill(gain, 0, MAX_GAIN)}
                onChange={(event) => setReferenceGain(track.sha256, Number(event.target.value))}
                aria-label={volumeLabel}
                title={volumeLabel}
              />
              <LevelMeter
                engineRef={engineRef}
                source={`reference:${track.sha256}`}
                active={playing}
              />
            </div>
          );
        })}
        {references.length === 0 ? (
          <div
            className="track-head ref-ghost-head"
            style={{ height: REF_LANE_HEIGHT }}
            aria-hidden="true"
          />
        ) : null}
      </div>

      <div className="track-head ref-add-row" style={{ height: REF_ADD_HEIGHT }}>
        <button
          type="button"
          className="btn subtle small ref-add-btn"
          onClick={() => void chooseReferenceFile()}
          disabled={refBusy}
          title={tt('arrange.add-reference')}
        >
          {refBusy ? tt('inspector.reading-file') : tt('arrange.add-reference')}
        </button>
      </div>
    </div>
  );
}
