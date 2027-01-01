import { buildTimeline, formatBeat, formatTime } from '@/lib/timeline';
import type { Cue, Section, Song } from '@/lib/types';
import { compareSongs, countVoices, type CueChange, type SectionChange } from '../draftDiff';
import { useText, type Text } from './useText';

type Kind = 'added' | 'removed' | 'changed' | 'moved' | 'same';

const FIELDS = [
  ['name', ({ name }: Section) => name],
  ['bpm', ({ bpm }: Section) => bpm],
  ['meter', ({ beatsPerBar, beatUnit }: Section) => `${beatsPerBar}/${beatUnit}`],
  ['bars', ({ bars }: Section) => bars],
  ['subdivision', ({ subdivision }: Section) => subdivision],
] as const;

const Tag = ({ kind, tt }: { kind: Kind; tt: Text }) => (
  <span className={`diff-tag ${kind}`}>{tt(`diff.${kind}`)}</span>
);
const kindOf = ({ before, after }: { before?: unknown; after?: unknown }) =>
  !before ? 'added' : !after ? 'removed' : 'changed';

/** What a draft changes, worked out from the two songs themselves. */
export default function SongDiff({ before, after }: { before: Song; after: Song }) {
  const { tt } = useText();
  const [old, next] = [before, after].map((song) => formatTime(buildTimeline(song).duration));
  const { ready, silent, characters } = countVoices(before, after);
  const names = new Map(before.sections.map(({ id, name }) => [id, name]));
  return (
    <div className="song-summary">
      <p>{old === next ? tt('review.length', old) : tt('review.length-changed', old, next)}</p>
      {ready > 0 && <p>{tt('review.speech', ready)}</p>}
      {silent > 0 && <p>{tt('review.silent', silent, characters)}</p>}
      {!ready && !silent && <p>{tt('review.no-voices')}</p>}
      <ol>
        {compareSongs(before, after).map((row) => (
          <li key={(row.after ?? row.before)!.id}>
            <SectionRow row={row} names={names} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function SectionRow({ row, names }: { row: SectionChange; names: Map<string, string> }) {
  const { tt } = useText();
  const { before, after, moved, cues, sameCues } = row;
  const section = (after ?? before)!;
  const fields =
    before && after ? FIELDS.filter(([, value]) => value(before) !== value(after)) : [];
  const same = before && after && !fields.length && !cues.length;
  return (
    <>
      <strong>{section.name}</strong> {(!before || !after) && <Tag kind={kindOf(row)} tt={tt} />}
      {before && after && !same && <Tag kind="changed" tt={tt} />}
      {moved && <Tag kind="moved" tt={tt} />}
      {same && !moved && <Tag kind="same" tt={tt} />}
      {!before && (
        <p>
          {tt(
            'diff.section',
            section.bpm,
            `${section.beatsPerBar}/${section.beatUnit}`,
            section.bars,
            section.subdivision,
          )}
        </p>
      )}
      {(fields.length > 0 || cues.length > 0) && (
        <ul>
          {fields.map(([field, value]) => (
            <li key={field}>
              {tt(`diff.${field}`)}: {tt('diff.arrow', value(before!), value(after!))}
            </li>
          ))}
          {cues.map((cue) => (
            <li key={(cue.after ?? cue.before)!.id}>
              <Tag kind={kindOf(cue)} tt={tt} /> <CueText cue={cue} names={names} />
            </li>
          ))}
        </ul>
      )}
      {!same && sameCues > 0 && <p>{tt('diff.same-cues', sameCues)}</p>}
    </>
  );
}

function CueText({
  cue: { before, after },
  names,
}: {
  cue: CueChange;
  names: Map<string, string>;
}) {
  const { locale, tt } = useText();
  const languages = new Intl.DisplayNames(locale, { type: 'language', fallback: 'code' });
  const describe = (cue: Cue) =>
    tt('diff.cue', cue.text, cue.bar, formatBeat(cue), languages.of(cue.languageCode)!);
  if (!before || !after) return describe((after ?? before)!);
  const from =
    before.sectionId === after.sectionId
      ? ''
      : ` (${tt('diff.from-section', names.get(before.sectionId) ?? '')})`;
  return tt('diff.arrow', describe(before) + from, describe(after));
}
