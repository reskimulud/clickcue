import { formatBeat } from '@/lib/timeline';
import type { PlaybackFailure } from '@/lib/audioDecode';
import type { Song } from '@/lib/types';
import type { Playback } from './hooks/usePlayback';
import type { Translate } from './types';

function describe(failure: PlaybackFailure, song: Song, tt: Translate) {
  switch (failure.kind) {
    case 'cue': {
      const section = song.sections.find((item) => item.id === failure.sectionId);
      return tt(
        'playback.cue',
        section?.name || tt('inspector.section'),
        failure.bar,
        formatBeat(failure),
      );
    }
    case 'reference':
      return tt('playback.reference', failure.index + 1);
    case 'interrupted':
      return tt('playback.paused');
    case 'context':
      return tt('playback.context');
  }
}

export default function PlaybackNotice({
  failure,
  playback,
  song,
  tt,
}: {
  failure: PlaybackFailure;
  playback: Playback;
  song: Song;
  tt: Translate;
}) {
  const canSkip = failure.kind === 'cue' || failure.kind === 'reference';
  return (
    <div className="notice err playback-notice">
      <span role="alert">
        {describe(failure, song, tt)}
        {canSkip && !playback.canPlayClick ? ' ' + tt('playback.muted') : null}
      </span>
      <button className="btn primary" type="button" onClick={() => playback.retry()}>
        {tt('playback.retry')}
      </button>
      {canSkip && playback.canPlayClick ? (
        <button className="btn subtle" type="button" onClick={() => playback.retry(true)}>
          {tt('playback.click')}
        </button>
      ) : null}
      <button
        type="button"
        onClick={playback.stopPlayback}
        aria-label={tt('aria.close-notification')}
      >
        ×
      </button>
    </div>
  );
}
