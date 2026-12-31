import type { TrackName } from '@/lib/audio';
import type { Translate } from '../types';
import { MAX_GAIN, rangeFill } from '../controls';
import { TrackIcon, SpeakerIcon } from '../StudioIcons';
import type { Mixer } from '../hooks/useMixer';
import type { Playback } from '../hooks/usePlayback';
import LevelMeter from './LevelMeter';

export default function MixerChannel({
  source,
  label,
  title,
  height,
  mixer,
  playback,
  compact = false,
  detailed = false,
  tt,
}: {
  source: TrackName | { sha256: string };
  label: string;
  title: string;
  height: number;
  mixer: Mixer;
  playback: Playback;
  compact?: boolean;
  detailed?: boolean;
  tt: Translate;
}) {
  const reference = typeof source !== 'string';
  const { mix } = mixer;
  const key = reference ? (`reference:${source.sha256}` as const) : source;
  const output = mixer.routes[key];
  const gain = reference
    ? mix.referenceGains[source.sha256]
    : mix[source === 'click' ? 'clickGain' : 'cueGain'];
  const muted = reference ? Boolean(mix.muted.references[source.sha256]) : mix.muted[source];
  const muteLabel = tt(muted ? 'arrange.unmute' : 'arrange.mute') + ' ' + title;
  const volumeLabel = tt('arrange.volume', title, Math.round(gain * 100));
  const className = reference ? 'ref-track-head' : 'track-head-' + source;
  function toggle() {
    if (reference) mixer.toggleReferenceMute(source.sha256);
    else mixer.toggleMute(source);
  }
  function changeGain(value: number) {
    if (reference) mixer.setReferenceGain(source.sha256, value);
    else mixer.setTrackGain(source, value);
  }

  return (
    <div
      className={`track-head track-head-mix ${compact ? 'compact-track' : ''} ${
        detailed ? 'mixer-channel' : ''
      } ${className} ${muted ? 'is-muted' : ''}`}
      style={{ height }}
      title={output ? title + ' · ' + tt('output.' + output) : title}
    >
      <span className="track-label" aria-hidden="true">
        {output ? (
          <strong className="output-side">{output === 'left' ? 'L' : 'R'}</strong>
        ) : (
          <TrackIcon track={reference ? 'reference' : source} />
        )}
        <span className="track-micro">{label}</span>
      </span>
      <button
        type="button"
        className="mute-btn"
        onClick={toggle}
        aria-pressed={muted}
        aria-label={muteLabel}
        title={muteLabel}
      >
        <SpeakerIcon muted={muted} />
      </button>
      {detailed && (
        <span className="track-gain-value" aria-hidden="true">
          {Math.round(gain * 100)}%
        </span>
      )}
      {!compact && (
        <input
          className="track-gain"
          data-history-drag
          type="range"
          min={0}
          max={MAX_GAIN}
          step={0.05}
          value={gain}
          style={rangeFill(gain, 0, MAX_GAIN)}
          onChange={(event) => changeGain(Number(event.target.value))}
          aria-label={volumeLabel}
          title={volumeLabel}
        />
      )}
      <LevelMeter
        engineRef={playback.engineRef}
        source={key}
        active={playback.status === 'playing'}
      />
    </div>
  );
}
