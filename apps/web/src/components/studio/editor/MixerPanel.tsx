import { useState } from 'react';
import { usePanelEscape } from '../hooks/usePanelEscape';
import MasterMeter from './MasterMeter';
import MixerChannel from './MixerChannel';
import OutputRouting from '../OutputRouting';
import type { Song } from '@/lib/types';
import type { Mixer } from '../hooks/useMixer';
import type { Playback } from '../hooks/usePlayback';
import type { Translate } from '../types';

const ROW_HEIGHT = 64;

export default function MixerPanel({
  song,
  mixer,
  playback,
  tt,
  close,
}: {
  song: Song;
  mixer: Mixer;
  playback: Playback;
  tt: Translate;
  close: () => void;
}) {
  const [routing, setRouting] = useState(false);
  usePanelEscape(true, playback.playing, close);
  return (
    <section className="studio-panel mixer-panel" aria-label={tt('studio.mixer')} tabIndex={-1}>
      <header className="studio-panel-head">
        <h2>{routing ? tt('studio.mixer-routing') : tt('studio.mixer')}</h2>
        <div className="studio-panel-actions">
          {routing ? (
            <button type="button" className="btn subtle small" onClick={() => setRouting(false)}>
              {tt('studio.mixer-back')}
            </button>
          ) : (
            <button
              type="button"
              className="btn subtle small"
              aria-pressed={routing}
              onClick={() => setRouting(true)}
            >
              {tt('studio.mixer-routing')}
            </button>
          )}
          <button type="button" className="btn subtle small panel-close" onClick={close}>
            {tt('commands.close')}
          </button>
        </div>
      </header>
      {routing ? (
        <div className="studio-panel-scroll">
          <div className="mixer-routing-view">
            {playback.playing && (
              <button type="button" className="btn primary" onClick={playback.stopPlayback}>
                {tt('transport.stop')}
              </button>
            )}
            <OutputRouting mixer={mixer} references={song.references} tt={tt} />
          </div>
        </div>
      ) : (
        <div className="mixer-body">
          <MasterMeter
            engineRef={playback.engineRef}
            active={playback.status === 'playing'}
            tt={tt}
          />
          <div className="mixer-channels">
            <MixerChannel
              source="click"
              label={tt('arrange.track.click-title')}
              title={tt('arrange.track.click-title')}
              height={ROW_HEIGHT}
              detailed
              mixer={mixer}
              playback={playback}
              tt={tt}
            />
            <MixerChannel
              source="cue"
              label={tt('arrange.track.cue-title')}
              title={tt('arrange.track.cue-title')}
              height={ROW_HEIGHT}
              detailed
              mixer={mixer}
              playback={playback}
              tt={tt}
            />
            {song.references.map((track, index) => {
              const label = tt('arrange.track.reference-index', index + 1) + ' · ' + track.name;
              return (
                <MixerChannel
                  key={track.sha256}
                  source={{ sha256: track.sha256 }}
                  label={label}
                  title={label}
                  height={ROW_HEIGHT}
                  detailed
                  mixer={mixer}
                  playback={playback}
                  tt={tt}
                />
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
