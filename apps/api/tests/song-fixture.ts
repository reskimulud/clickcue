import { randomUUID } from 'node:crypto';

// Synthetic MPEG-1 Layer III frames at 128 kbps, 48 kHz. Padding adds one byte.
export function mp3(size = 384, seed = 0) {
  const bytes = Buffer.alloc(size);
  let extra = size % 384;
  for (let at = 0; at < size;) {
    const padding = extra-- > 0 ? 1 : 0;
    bytes.set([0xff, 0xfb, 0x94 + padding * 2, 0], at);
    at += 384 + padding;
  }
  bytes[size - 1] = seed;
  return bytes.toString('base64');
}

export function cue(audioKey: string) {
  return {
    id: audioKey,
    audioKey,
    sectionId: 'verse',
    bar: 1,
    beat: 2,
    tick: 240,
    text: 'Verse',
    languageCode: 'id-ID',
    voice: '',
    speakingRate: 1,
    gain: 1,
    pan: 0,
  };
}

export function attempt(parent = '', clips: Record<string, string> = {}) {
  return {
    id: randomUUID(),
    parent,
    schema: 1,
    clips,
    song: {
      title: randomUUID().toString(),
      clickGain: 0.8,
      cueGain: 1,
      sections: [
        {
          id: 'verse',
          name: 'Verse',
          bpm: 120,
          beatsPerBar: 4,
          beatUnit: 4,
          bars: 4,
          subdivision: 1,
        },
      ],
      references: [
        { name: 'reference.wav', size: 123, sha256: 'f'.repeat(64), gain: 1, offset: -0.5 },
      ],
      cues: Object.keys(clips).map(cue),
    },
  };
}
