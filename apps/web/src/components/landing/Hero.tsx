import Link from 'next/link';
import { memo, useImperativeHandle, type Ref } from 'react';
import { t, type Locale } from '@/lib/i18n';
import Icon from './Icon';
import { demo, tracks } from './demo';
import { useSoundCheck } from './hooks/useSoundCheck';

const SoundWaves = memo(function SoundWaves() {
  return (
    <svg className="lp-waves" aria-hidden="true" viewBox="0 0 1600 620" preserveAspectRatio="none">
      <defs>
        <linearGradient id="wave-ink">
          <stop stopColor="#fc458e" stopOpacity=".1" />
          <stop offset=".32" stopColor="#f43898" />
          <stop offset=".58" stopColor="#d152ff" />
          <stop offset=".82" stopColor="#8563ff" />
          <stop offset="1" stopColor="#339bff" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#wave-ink)" strokeWidth=".85">
        {Array.from({ length: 42 }, (_, i) => (
          <path
            key={i}
            opacity={0.16 + i * 0.012}
            d={`M-10 ${440 + i * 3} C260 ${650 - i * 6} 370 ${590 + i * 2} 625 ${435 + i * 2} S890 ${250 + i * 9} 1120 ${360 + i * 2} S1430 ${255 - i * 9} 1610 ${180 + i * 6}`}
          />
        ))}
      </g>
    </svg>
  );
});

const Lane = memo(function Lane({ track }: { track: (typeof tracks)[number] }) {
  if (track === 'click')
    return (
      <>
        {Array.from({ length: demo.beats }, (_, i) => (
          <i key={i} />
        ))}
      </>
    );
  if (track === 'cue')
    return (
      <>
        {demo.cues.map(({ text, time }) => (
          <span key={text} style={{ left: `${(time / demo.duration) * 100}%` }}>
            <Icon name="wave" size={14} />
            {text}
          </span>
        ))}
      </>
    );
  return null;
});

export default function Hero({
  locale,
  onPlay,
  ref,
}: {
  locale: Locale;
  onPlay: () => void;
  ref: Ref<{ stop: () => void }>;
}) {
  const tt = (key: string) => t(key, locale);
  const { active, muted, status, time, toggle, play, stop } = useSoundCheck(onPlay);
  useImperativeHandle(ref, () => ({ stop }), [stop]);
  const playLabel = tt(active ? 'demo.stop' : 'demo.play');
  const progress = `${(time / demo.duration) * 100}%`;

  const togglePlayback = active ? stop : play;
  return (
    <section className="lp-hero" aria-labelledby="headline">
      <SoundWaves />
      <div className="lp-width lp-split">
        <div className="lp-pitch">
          <div className="lp-kicker">
            <Icon name="wave" size={21} /> {tt('hero.kicker')}
          </div>
          <h1 id="headline">
            {tt('hero.beat')}
            <br />
            <span>{tt('hero.cue')}</span>
          </h1>
          <p>{tt('hero.lead')}</p>
          <div className="lp-actions">
            <Link className="lp-button lp-primary" href="/studio">
              {t('nav.open-studio', locale)}
              <Icon name="arrow" size={19} />
            </Link>
            <button className="lp-button lp-secondary" onClick={togglePlayback}>
              <Icon name={active ? 'stop' : 'play'} size={16} />
              {playLabel}
            </button>
          </div>
        </div>
        <div className="lp-player" role="group" aria-label={tt('demo.label')}>
          <div className="demo-top">
            <Icon name="wave" size={24} />
            <strong>{demo.title}</strong>
            <span>
              <Icon name="metronome" size={16} />
              {demo.tempo} BPM
            </span>
            <span>{demo.meter}</span>
          </div>
          <div className="demo-grid">
            <div className="demo-labels">
              <div className="demo-beats" aria-hidden="true">
                {[0, 1, 2, 3].map((n) => (
                  <i
                    key={n}
                    className={
                      active && Math.floor((time * demo.tempo) / 60) % 4 === n ? 'lit' : ''
                    }
                  />
                ))}
              </div>
              {tracks.map((track) => {
                const label = { click: 'Click', cue: 'Cue', drums: 'Drums' }[track];
                const action = tt(muted[track] ? 'demo.unmute' : 'demo.mute');
                return (
                  <button
                    key={track}
                    title={action + ' ' + label}
                    className={`demo-${track}`}
                    aria-label={tt('demo.mute') + ' ' + label}
                    aria-pressed={muted[track]}
                    onClick={() => toggle(track)}
                  >
                    <Icon name={muted[track] ? 'muted' : 'speaker'} size={17} />
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="demo-roll" aria-hidden="true">
              <div className="demo-regions">
                {demo.sections.map((name, i) => (
                  <span
                    key={name}
                    className={
                      Math.floor((time * demo.sections.length) / demo.duration) === i
                        ? 'selected'
                        : ''
                    }
                  >
                    {name}
                  </span>
                ))}
              </div>
              {tracks.map((track) => (
                <div
                  key={track}
                  className={`demo-lane demo-${track}${muted[track] ? ' is-muted' : ''}`}
                >
                  <Lane track={track} />
                </div>
              ))}
              <div className="demo-needle" style={{ left: progress }} />
            </div>
          </div>
          <div className="demo-controls">
            <button
              className="demo-play"
              onClick={togglePlayback}
              aria-label={playLabel}
              title={playLabel}
            >
              <Icon name={active ? 'stop' : 'play'} size={22} />
            </button>
            <button
              className="demo-replay"
              onClick={play}
              aria-label={tt('demo.replay')}
              title={tt('demo.replay')}
            >
              <Icon name="replay" size={18} />
            </button>
            <div className="demo-progress" aria-hidden="true">
              <i style={{ width: progress }} />
            </div>
            <span className="demo-clock">
              0:{String(Math.floor(time)).padStart(2, '0')} <span>/ 0:{demo.duration}</span>
            </span>
          </div>
          <div className="demo-caption" role="status">
            {status === 'error' ? (
              tt('demo.error')
            ) : status === 'loading' ? (
              tt('demo.loading')
            ) : (
              <>
                <Icon name="headphones" size={15} />
                {tt('demo.hint')}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
