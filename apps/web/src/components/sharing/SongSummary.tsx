import { formatBeat, formatTime, sectionDuration } from '@/lib/timeline';
import type { CloudSong } from '@/lib/songPayload';
import type { Translate } from '@/components/studio/types';
import './summary.css';

export default function SongSummary({ content, tt }: { content: CloudSong; tt: Translate }) {
  const { song } = content;
  const bars = song.sections.reduce((total, s) => total + s.bars, 0);
  const duration = song.sections.reduce((total, s) => total + sectionDuration(s), 0);
  const cues = new Map<string, typeof song.cues>();
  for (const cue of song.cues) {
    const group = cues.get(cue.sectionId);
    if (group) group.push(cue);
    else cues.set(cue.sectionId, [cue]);
  }
  return (
    <div className="snapshot-summary">
      <p className="snapshot-stats">
        {tt('summary.stats', song.sections.length, bars, formatTime(duration))}
      </p>
      <h3>{tt('summary.arrangement')}</h3>
      <ol>
        {song.sections.map((section, i) => {
          const ordered = cues
            .get(section.id)
            ?.sort((a, b) => a.bar - b.bar || a.beat - b.beat || (a.tick ?? 0) - (b.tick ?? 0));
          return (
            <li key={i}>
              <div className="part-heading">
                <strong>{section.name}</strong>
                <span>
                  {tt(
                    'summary.section',
                    section.bpm,
                    section.beatsPerBar + '/' + section.beatUnit,
                    section.bars,
                  )}
                </span>
              </div>
              {ordered?.length && (
                <ul>
                  {ordered.map((cue, j) => (
                    <li key={j}>
                      <span>{tt('summary.position', cue.bar, formatBeat(cue))}</span>
                      <b>“{cue.text}”</b>
                      <span>{tt('audioKey' in cue ? 'summary.audio' : 'summary.text')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      {song.references.length > 0 && (
        <>
          <h3>{tt('summary.files')}</h3>
          <p>{tt('summary.recordings')}</p>
          <ul>
            {song.references.map((track, i) => (
              <li key={i}>
                <b>{track.name}</b>
                <span>{(track.size / 1048576).toFixed(1)} MB</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p>{tt('summary.details')}</p>
    </div>
  );
}
