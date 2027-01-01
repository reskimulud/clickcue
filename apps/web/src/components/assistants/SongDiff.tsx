import { useMemo } from 'react';
import { draftDiff } from '@/lib/draftDiff';
import type { Review } from '@/lib/draftReview';
import { formatBeat, formatTime } from '@/lib/timeline';
import type { Cue, CueAudio, Section, Song } from '@/lib/types';
import type { Translate } from '../studio/types';

type Props = {
  row: Extract<Review, { status: 'ready' }>;
  audio: Record<string, CueAudio>;
  tt: Translate;
};
type Pair = { before?: string; after?: string };

function Change({ before, after, tt }: Pair & { tt: Translate }) {
  const kind = !before ? 'added' : !after ? 'removed' : 'changedItem';
  return (
    <li>
      <span className={'draft-tag ' + kind}>{tt('draft.' + kind)}</span>
      <div>
        {before && (
          <div className="draft-old">
            <span aria-hidden="true">− </span>
            <bdi>{before}</bdi>
          </div>
        )}
        {after && (
          <div>
            <span aria-hidden="true">+ </span>
            <bdi>{after}</bdi>
          </div>
        )}
      </div>
    </li>
  );
}

export default function SongDiff({ row, audio, tt }: Props) {
  const { before, after } = row;
  const diff = useMemo(() => draftDiff(before, after, audio), [before, after, audio]);
  function section({ item: s, index }: { item: Section; index: number }) {
    return tt(
      'draft.section',
      index + 1,
      s.name,
      s.bpm,
      s.beatsPerBar,
      s.beatUnit,
      s.bars,
      s.subdivision,
    );
  }
  function cue(c: Cue, song: Song) {
    const index = song.sections.findIndex((s) => s.id === c.sectionId);
    return tt(
      'draft.cue',
      index + 1,
      song.sections[index]?.name,
      c.bar,
      formatBeat(c),
      c.text,
      c.languageCode,
    );
  }
  return (
    <div className="draft-diff">
      <div className="draft-length">
        <div>
          {tt('draft.before')}
          <strong>{formatTime(diff.before)}</strong>
        </div>
        <span aria-hidden="true">→</span>
        <div>
          {tt('draft.after')}
          <strong>{formatTime(diff.after)}</strong>
        </div>
      </div>
      {diff.before !== diff.after && (
        <p>{tt('draft.duration', Number((diff.after - diff.before).toFixed(2)))}</p>
      )}
      {diff.ready > 0 && <p>{tt('draft.ready', diff.ready)}</p>}
      {diff.silent > 0 && (
        <p className="draft-warning">{tt('draft.silent', diff.silent, diff.characters)}</p>
      )}
      {diff.warnings.map(({ cue, next }, i) => (
        <p className="draft-warning" key={i}>
          {next === undefined ? tt('draft.past', cue) : tt('draft.overlap', cue, next)}
        </p>
      ))}
      {diff.sections.length > 0 && (
        <>
          <h4>{tt('draft.sections')}</h4>
          <ul>
            {diff.sections.map(({ before, after }) => (
              <Change
                key={(after ?? before)!.item.id}
                before={before && section(before)}
                after={after && section(after)}
                tt={tt}
              />
            ))}
          </ul>
        </>
      )}
      {diff.cues.length > 0 && (
        <>
          <h4>{tt('draft.cues')}</h4>
          <ul>
            {diff.cues.map(({ before: old, after: next }) => (
              <Change
                key={(next ?? old)!.item.id}
                before={old && cue(old.item, before)}
                after={next && cue(next.item, after)}
                tt={tt}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
