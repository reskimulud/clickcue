// Pure wire contract used by Studio before sending and Nest before persistence.
// Add fields explicitly and bump the schema before accepting new song data.
export const SONG_SCHEMA = 1;
export const MAX_SONG_BYTES = 1024 * 1024;
export const MAX_SONG_CLIP_BYTES = 20 * 1024 * 1024;
export const hashPattern = /^[a-f0-9]{64}$/;
export const revisionPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

function invalid(): never {
  throw new Error('Invalid song');
}

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number, required = false) {
  if (
    typeof value !== 'string' ||
    value.length > max ||
    (required && !value) ||
    value.includes('\0')
  )
    invalid();
  return value;
}

function number(value: unknown, min: number, max: number, integer = false) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    (integer && !Number.isInteger(value))
  )
    invalid();
  return value;
}

function section(value: unknown) {
  const item = record(value);
  const subdivision = item.subdivision;
  if (subdivision !== 1 && subdivision !== 2) invalid();
  if (item.beatUnit !== 4 && item.beatUnit !== 8) invalid();
  return {
    id: text(item.id, 128, true),
    name: text(item.name, 40),
    bpm: number(item.bpm, 20, 320),
    beatsPerBar: number(item.beatsPerBar, 1, 16, true),
    beatUnit: item.beatUnit,
    bars: number(item.bars, 1, 999, true),
    subdivision: subdivision as 1 | 2,
  };
}

function cue(value: unknown, sections: Set<string>) {
  const item = record(value);
  const sectionId = text(item.sectionId, 128, true);
  if (!sections.has(sectionId)) invalid();
  const languageCode = text(item.languageCode, 64, true);
  const voice = text(item.voice, 64);
  if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(languageCode) || !/^[A-Za-z0-9-]*$/.test(voice))
    invalid();
  return {
    id: text(item.id, 128, true),
    sectionId,
    bar: number(item.bar, 1, 999, true),
    beat: number(item.beat, 1, 16, true),
    ...(item.tick === undefined ? {} : { tick: number(item.tick, 1, 959, true) }),
    text: text(item.text, 300),
    languageCode,
    voice,
    speakingRate: number(item.speakingRate, 0.5, 1.5),
    gain: number(item.gain, 0, 1.5),
    pan: number(item.pan, -1, 1),
  };
}

function reference(value: unknown) {
  const item = record(value);
  const sha256 = text(item.sha256, 64);
  if (!hashPattern.test(sha256)) invalid();
  return {
    name: text(item.name, 4096).split(/[\\/]/).at(-1)!.slice(0, 255),
    size: number(item.size, 0, Number.MAX_SAFE_INTEGER, true),
    sha256,
    gain: number(item.gain, 0, 1.5),
    offset: number(item.offset, -3600, 3600),
  };
}

export function toCloudSong(raw: unknown, clips: unknown) {
  const song = record(raw);
  const hashes = record(clips);
  if (
    !Array.isArray(song.sections) ||
    !song.sections.length ||
    !Array.isArray(song.cues) ||
    !Array.isArray(song.references) ||
    song.references.length > 32
  )
    invalid();

  const sections = song.sections.map(section);
  const ids = new Set(sections.map((item) => item.id));
  const used = new Map<string, string>();
  const cues = song.cues.map((value: unknown) => {
    const fields = cue(value, ids);
    const key = record(value).audioKey;
    if (key === undefined) return fields;
    const audioKey = text(key, 128, true);
    if (!/^[A-Za-z0-9_-]+$/.test(audioKey) || !Object.hasOwn(hashes, audioKey)) invalid();
    const hash = text(hashes[audioKey], 64);
    if (!hashPattern.test(hash)) invalid();
    used.set(audioKey, hash);
    return { ...fields, audioKey };
  });

  return {
    song: {
      title: text(song.title, 120),
      sections,
      cues,
      references: song.references.map(reference),
      clickGain: number(song.clickGain, 0, 1.5),
      cueGain: number(song.cueGain, 0, 1.5),
    },
    clips: Object.fromEntries(used),
  };
}

export type CloudSong = ReturnType<typeof toCloudSong>;
