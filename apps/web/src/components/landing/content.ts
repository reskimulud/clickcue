export const benefits = [
  ['free', 'benefit.free'],
  ['account', 'benefit.account'],
  ['offline', 'benefit.offline'],
  ['shield', 'benefit.shield'],
] as const;

export const views = [
  {
    icon: 'editor',
    name: 'showcase.editor.name',
    image: 'studio',
    detail: 'showcase.editor.detail',
  },
  {
    icon: 'mixer',
    name: 'showcase.mixer.name',
    image: 'tracks',
    detail: 'showcase.mixer.detail',
  },
  {
    icon: 'live',
    name: 'showcase.live.name',
    image: 'live',
    detail: 'showcase.live.detail',
  },
] as const;

export const features = [
  {
    icon: 'metronome',
    title: 'feature.click.title',
    description: 'feature.click.body',
  },
  {
    icon: 'wave',
    title: 'feature.cue.title',
    description: 'feature.cue.body',
  },
  {
    icon: 'live',
    title: 'feature.live.title',
    description: 'feature.live.body',
  },
  {
    icon: 'mixer',
    title: 'feature.mixer.title',
    description: 'feature.mixer.body',
  },
  {
    icon: 'file',
    title: 'feature.file.title',
    description: 'feature.file.body',
  },
  {
    icon: 'offline',
    title: 'feature.offline.title',
    description: 'feature.offline.body',
  },
] as const;

export const steps = [
  ['step.song.title', 'step.song.body'],
  ['step.cue.title', 'step.cue.body'],
  ['step.play.title', 'step.play.body'],
] as const;

export const faq = [
  ['faq.free.title', 'faq.free.body'],
  ['faq.account.title', 'faq.account.body'],
  ['faq.offline.title', 'faq.offline.body'],
  ['faq.privacy.title', 'faq.privacy.body'],
  ['faq.mobile.title', 'faq.mobile.body'],
  ['faq.interface.title', 'faq.interface.body'],
  ['faq.share.title', 'faq.share.body'],
  ['faq.voice.title', 'faq.voice.body'],
] as const;
