import MidiSettings from './MidiSettings';
import { formatBeat } from '@/lib/timeline';
import { useEffect } from 'react';
import LiveWarnings, { type FixTarget } from './LiveWarnings';
import { useWakeLock } from '../hooks/useWakeLock';
import { usePreflight } from '../hooks/usePreflight';
import type { StudioProject } from '../hooks/useProject';
import OutputRouting from '../OutputRouting';
import type { Mixer } from '../hooks/useMixer';
import PreflightPanel from './PreflightPanel';
import type { Song } from '@/lib/types';
import { formatTime, type Timeline } from '@/lib/timeline';
import type { Translate } from '../types';
import type { Cues } from '../hooks/useCues';
import type { Playback } from '../hooks/usePlayback';

export default function LiveMode({
  song,
  mixer,
  timeline,
  playback,
  hasAudio,
  state,
  fix,
  tt,
}: {
  song: Song;
  mixer: Mixer;
  timeline: Timeline;
  playback: Playback;
  hasAudio: Cues['hasAudio'];
  state: StudioProject;
  fix: FixTarget;
  tt: Translate;
}) {
  const {
    playing,
    liveSection,
    livePos,
    countIn,
    setCountIn,
    startPlayback,
    stopPlayback,
    goToSection,
  } = playback;
  const { sections, references } = song;
  const totalDuration = timeline.duration;
  const selectedSectionIndex = Math.min(liveSection, Math.max(0, sections.length - 1));
  const displaySectionIndex = livePos?.sectionIndex ?? selectedSectionIndex;
  const displaySpan = timeline.spans[displaySectionIndex];
  const fromTime = livePos
    ? livePos.time + 0.02
    : (timeline.spans[selectedSectionIndex]?.start ?? 0);
  const nextCue = timeline.cues.find((entry) => entry.time >= fromTime);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const wake = useWakeLock();
  const preflight = usePreflight(state, playback);
  const { disconnected } = preflight;
  const sectionName = (id: string) =>
    sections.find((s) => s.id === id)?.name ?? tt('inspector.section');
  const connectedReferences = references.length - disconnected.length;

  return (
    <div className="live">
      <div className="live-stage">
        <section className="live-panel" aria-label={tt('aria.live-mode')}>
          <div className="live-top">
            <div>
              <span className="eyebrow" aria-live="polite">
                {playback.status === 'idle'
                  ? tt('check.stopped')
                  : playback.status === 'playing'
                    ? playback.clickOnly
                      ? tt('playback.click-active')
                      : tt('live.status-playing')
                    : tt('playback.' + playback.status)}
              </span>
              <div className="live-section-name">
                {displaySpan?.section.name || tt('live.no-section')}
              </div>
              <div className="live-position" aria-live="off">
                {livePos
                  ? tt('live.bar-beat', livePos.bar, livePos.beat)
                  : tt('live.start-from-section', selectedSectionIndex + 1)}
              </div>
              {livePos && livePos.countInLeft > 0 ? (
                <div className="count-in">
                  {tt('live.count-in', livePos.countInLeft.toFixed(1))}
                </div>
              ) : null}
            </div>
            <div className="live-clock">
              <span>
                {livePos ? formatTime(livePos.time) : '0:00'} / {formatTime(totalDuration)}
              </span>
              <span className="hint">{tt('live.output-hint')}</span>
            </div>
          </div>

          <button
            type="button"
            className="btn subtle check-link"
            onClick={() => {
              const details = document.querySelector<HTMLDetailsElement>('#preflight > details');
              if (details) {
                details.open = true;
                details.querySelector('summary')?.focus();
                details.scrollIntoView({ block: 'start' });
              }
            }}
          >
            {tt('check.title')} ↓
          </button>
          <div className="live-chips" aria-label={tt('aria.choose-section')}>
            {sections.map((section, index) => (
              <button
                key={section.id}
                type="button"
                className={index === displaySectionIndex ? 'live-chip active' : 'live-chip'}
                onClick={() => goToSection(index)}
              >
                <span>{index + 1}</span>
                {section.name || tt('inspector.section-number', index + 1)}
              </button>
            ))}
          </div>

          <div className="live-controls">
            <button
              type="button"
              className="btn subtle live-nav"
              onClick={() => goToSection(selectedSectionIndex - 1)}
              disabled={selectedSectionIndex <= 0}
            >
              {tt('live.previous')}
            </button>
            {playing ? (
              <button type="button" className="btn primary live-main" onClick={stopPlayback}>
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  aria-hidden="true"
                  fill="currentColor"
                >
                  <rect x="7" y="7" width="10" height="10" rx="2" />
                </svg>
                {tt('transport.stop')}
              </button>
            ) : (
              <button
                type="button"
                className="btn primary live-main"
                onClick={() => void startPlayback(selectedSectionIndex)}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  aria-hidden="true"
                  fill="currentColor"
                >
                  <path d="M8 5.5v13l11-6.5z" />
                </svg>
                {tt(playback.status === 'interrupted' ? 'check.resume' : 'live.start')}
              </button>
            )}
            <button
              type="button"
              className="btn subtle live-nav"
              onClick={() => goToSection(selectedSectionIndex + 1)}
              disabled={selectedSectionIndex >= sections.length - 1}
            >
              {tt('live.next')}
            </button>
          </div>

          <div className="live-options">
            <label className="check">
              <input
                type="checkbox"
                checked={countIn}
                onChange={(event) => setCountIn(event.target.checked)}
              />
              <span>{tt('live.count-in-option')}</span>
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={wake.enabled}
                onChange={wake.toggle}
                disabled={wake.status === 'unsupported'}
                aria-describedby="wake-status"
              />
              {tt('check.wake')}
            </label>
            {references.length > 0 ? (
              <span className={`pill ${connectedReferences === references.length ? 'ok' : 'warn'}`}>
                {connectedReferences === references.length
                  ? tt('live.reference-connected', connectedReferences)
                  : tt('live.reference-disconnected', connectedReferences, references.length)}
              </span>
            ) : (
              <span className="pill">{tt('live.no-reference')}</span>
            )}
          </div>

          <span role="status" className="hint check-result" id="wake-status">
            {wake.status === 'off'
              ? null
              : tt(wake.status === 'unsupported' ? 'check.noWake' : 'check.' + wake.status)}
          </span>
          <LiveWarnings data={preflight} playback={playback} fix={fix} song={song} tt={tt} />
          <div className="next-cue">
            <span className="eyebrow">{tt('inspector.next-cue')}</span>
            {nextCue ? (
              <p>
                <strong>{nextCue.cue.text || tt('live.cue-empty')}</strong>
                <span className="hint">
                  {' '}
                  ·{' '}
                  {tt(
                    'live.cue-position',
                    sectionName(nextCue.cue.sectionId),
                    nextCue.cue.bar,
                    formatBeat(nextCue.cue),
                  )}
                  {hasAudio(nextCue.cue) ? '' : tt('inspector.next-cue-not-rendered')}
                </span>
              </p>
            ) : (
              <p className="hint">{tt('inspector.next-cue-empty')}</p>
            )}
          </div>

          <div className="live-shortcuts">
            <span>
              <kbd>Space</kbd> {tt('inspector.shortcuts-space')}
            </span>
            <span>
              <kbd>←</kbd> <kbd>→</kbd> {tt('inspector.shortcuts-arrows')}
            </span>
            <span>
              <kbd>Esc</kbd> {tt('inspector.shortcuts-esc')}
            </span>
          </div>
        </section>
      </div>

      <div className="live-sidebar">
        <PreflightPanel data={preflight} playback={playback} tt={tt}>
          <h2 className="output-title">{tt('output.title')}</h2>
          <OutputRouting mixer={mixer} references={references} tt={tt} />
        </PreflightPanel>
        <MidiSettings playback={playback} sectionCount={sections.length} tt={tt} />
        <aside className="panel live-notes" aria-label={tt('aria.stage-notes')}>
          <h2>{tt('inspector.stage-notes-title')}</h2>
          <ul>
            <li>{tt('inspector.stage-notes-1')}</li>
            <li>{tt('inspector.stage-notes-2')}</li>
            <li>{tt('inspector.stage-notes-3')}</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
