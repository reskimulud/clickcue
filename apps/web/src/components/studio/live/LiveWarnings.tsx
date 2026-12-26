import type { Preflight } from '../hooks/usePreflight';
import type { Playback } from '../hooks/usePlayback';
import type { Selection, Translate } from '../types';
import type { Song } from '@/lib/types';

export type FixTarget = (selection: Selection) => void;
export default function LiveWarnings({
  data,
  playback,
  fix,
  tt,
  song,
}: {
  data: Preflight;
  playback: Playback;
  fix: FixTarget;
  tt: Translate;
  song: Song;
}) {
  const { missingCues, disconnected, brokenCues, brokenFiles } = data;
  const warning = (label: string, target: Selection, error = true) => (
    <div className={'live-warning' + (error ? ' error' : '')}>
      <span>{label}</span>
      <button type="button" className="btn subtle small" onClick={() => fix(target)}>
        {tt('inspector.go-editor')}
      </button>
    </div>
  );
  const badCue = song.cues.findIndex((c) => brokenCues.includes(c.id));
  const badFile = song.references.findIndex((f) => brokenFiles.includes(f.sha256));
  return (
    <>
      {disconnected[0]
        ? warning(
            tt('live.reference-warning', disconnected.length),
            { kind: 'reference', id: disconnected[0].sha256 },
            false,
          )
        : null}
      {missingCues[0]
        ? warning(tt('live.missing-cues', missingCues.length), {
            kind: 'cue',
            id: missingCues[0].id,
          })
        : null}
      {badCue >= 0
        ? warning(tt('check.badCue', badCue + 1), { kind: 'cue', id: song.cues[badCue]!.id })
        : null}
      {badFile >= 0
        ? warning(tt('check.badFile', badFile + 1), {
            kind: 'reference',
            id: song.references[badFile]!.sha256,
          })
        : null}
      {!playback.playing &&
      !playback.failure &&
      (!playback.canPlayClick || song.cues.length > 0 || song.references.length > 0) ? (
        playback.canPlayClick ? (
          <button
            type="button"
            className="btn subtle small click-rehearsal"
            onClick={() => playback.retry(true)}
          >
            {tt('check.clickRun')}
          </button>
        ) : (
          <div className="live-warning">
            <span>{tt('playback.muted')}</span>
            <button type="button" className="btn subtle small" onClick={() => fix(null)}>
              {tt('check.fixClick')}
            </button>
          </div>
        )
      ) : null}
    </>
  );
}
