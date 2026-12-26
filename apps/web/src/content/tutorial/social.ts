import { pageMetadata } from '../../lib/social';
import type { Lesson } from './lessons';

const posters = {
  introduction: 'Your first click track with a metronome set to 120 BPM',
  'manage-sections': 'Arrange a song with Intro, Verse and Chorus sections',
  'click-track': 'Feel the pulse with beats and subdivisions',
  'voice-cues': 'Add voice cues for Verse and Chorus',
  'reference-audio': 'Build a practice mix with backing tracks',
  'sync-and-offset': 'Align audio waveforms on the timeline',
  'live-mode': 'Take it on stage with Live Mode',
  mixer: 'Balance your mix with click, cue and drum faders',
  'save-and-open': 'Save and reopen a project and its audio files',
  'keyboard-shortcuts': 'Play by keyboard with Live Mode shortcuts',
  troubleshooting: 'Fix sound and sync problems',
};

// Written lessons share the closest episode poster. Keep this independent of
// the player, which may temporarily show a different episode.
const relatedPosters: Partial<Record<string, keyof typeof posters>> = {
  'studio-overview': 'introduction',
  'create-project': 'introduction',
  'tempo-and-time-signature': 'manage-sections',
  'reorder-sections': 'manage-sections',
  subdivision: 'click-track',
  'cue-timing': 'voice-cues',
  'generate-voice': 'voice-cues',
  'multiple-reference-tracks': 'reference-audio',
  'timeline-navigation': 'sync-and-offset',
  playback: 'click-track',
  'count-in': 'live-mode',
  'reconnect-audio': 'save-and-open',
  autosave: 'save-and-open',
  offline: 'introduction',
};

export function tutorialMetadata(lesson?: Lesson) {
  const slug = lesson?.slug ?? 'introduction';
  const poster = Object.hasOwn(posters, slug)
    ? (slug as keyof typeof posters)
    : (relatedPosters[slug] ?? 'introduction');
  return pageMetadata({
    path: lesson ? `/tutorial/${slug}` : '/tutorial',
    title: lesson ? `${lesson.title.en} · Tutorial · ClickCue` : 'Tutorial · ClickCue',
    description:
      lesson?.intro.en ??
      'Learn ClickCue in English or Bahasa Indonesia. Follow illustrated lessons on click tracks, voice cues, backing tracks and live performance.',
    image: `tutorial/${poster}`,
    alt: `ClickCue Studio Guides — ${posters[poster]}`,
    type: lesson ? 'article' : 'website',
  });
}
