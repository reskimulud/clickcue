import { buildTimeline, formatBeat, formatTime } from '@/lib/timeline';
import type { CloudSong } from '../songPayload';
import type { Text } from './useText';

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Everything a link shows. The owner's preview and the shared page both use it. */
export default function SongSummary({ content, tt }: { content: CloudSong; tt: Text }) {
  const { song } = content;
  const bars = song.sections.reduce((total, section) => total + section.bars, 0);
  const cuesIn = (section: string) =>
    song.cues
      .filter((cue) => cue.sectionId === section)
      .sort((a, b) => a.bar - b.bar || a.beat - b.beat || (a.tick ?? 0) - (b.tick ?? 0));
  return (
    <div className="song-summary">
      <p>
        {tt('summary.stats', song.sections.length, bars, formatTime(buildTimeline(song).duration))}
      </p>
      <h3>{tt('summary.arrangement')}</h3>
      <ol>
        {song.sections.map((section) => (
          <li key={section.id}>
            <strong>{section.name}</strong>{' '}
            <span>
              {tt(
                'summary.section',
                section.bpm,
                `${section.beatsPerBar}/${section.beatUnit}`,
                section.bars,
              )}
            </span>
            <ul>
              {cuesIn(section.id).map((cue) => (
                <li key={cue.id}>
                  “{cue.text}”{' '}
                  <span>
                    {tt('summary.position', cue.bar, formatBeat(cue))},{' '}
                    {tt(cue.audioKey ? 'summary.audio' : 'summary.text')}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {song.references.length > 0 && (
        <>
          <h3>{tt('summary.files')}</h3>
          <p>{tt('summary.recordings')}</p>
          <ul>
            {song.references.map((track) => (
              <li key={track.sha256}>
                {track.name} <span>{megabytes(track.size)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p>{tt('summary.details')}</p>
    </div>
  );
}
