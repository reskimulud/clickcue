import Icon, { type IconName } from './Icon';

export default function FeatureArt({ icon }: { icon: IconName }) {
  switch (icon) {
    case 'metronome':
      return (
        <div className="lp-pattern">
          {['Intro · 96 BPM', 'Verse · 120 BPM'].map((text, index) => (
            <div key={text}>
              {text}
              <div>
                {Array.from({ length: index ? 20 : 16 }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    case 'wave':
      return (
        <div className="lp-voice">
          <Icon name="wave" size={24} />
          Chorus
          <div />
        </div>
      );
    case 'live':
      return (
        <div className="lp-keys">
          <kbd>←</kbd>
          <kbd>Space</kbd>
          <kbd>→</kbd>
        </div>
      );
    case 'mixer':
      return (
        <div className="lp-stems">
          {['Drums', 'Bass', 'Guitar'].map((name) => (
            <div key={name}>
              <Icon name={name === 'Guitar' ? 'muted' : 'speaker'} size={14} />
              {name}
              <span />
            </div>
          ))}
        </div>
      );
    case 'file':
      return (
        <div className="lp-file">
          <Icon name="file" size={25} />
          Sound Check.mcue
          <Icon name="check" />
        </div>
      );
    default:
      return (
        <div className="lp-offline">
          <Icon name="offline" size={32} />
        </div>
      );
  }
}
