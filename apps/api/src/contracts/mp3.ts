export const MAX_CLIP_BYTES = 1024 * 1024;

// Layer III frame rates for MPEG-1, MPEG-2 and MPEG-2.5.
const BITRATES_1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const RATES: Record<number, number[]> = {
  0: [11025, 12000, 8000],
  2: [22050, 24000, 16000],
  3: [44100, 48000, 32000],
};

// A magic prefix alone is insufficient. Require complete, contiguous MP3 frames.
function duration(bytes: Uint8Array) {
  let at = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    if (bytes.length < 10 || bytes[3] < 2 || bytes[3] > 4) return;
    const size = bytes.subarray(6, 10);
    if (size.some((b) => b > 127)) return;
    at = 10 + size.reduce((n, b) => (n << 7) | b, 0);
    if (bytes[3] === 4 && bytes[5] & 16) at += 10;
  }
  let seconds = 0;
  while (at < bytes.length) {
    if (bytes.length - at < 4) return;
    const [sync, head, rates, flags] = bytes.subarray(at, at + 4);
    const version = (head >> 3) & 3;
    const rate = RATES[version]?.[(rates >> 2) & 3];
    const kilobits = (version === 3 ? BITRATES_1 : BITRATES_2)[rates >> 4];
    if (sync !== 0xff || (head & 0xe6) !== 0xe2 || !rate || !kilobits || (flags & 3) === 2) return;
    const samples = version === 3 ? 1152 : 576;
    seconds += samples / rate;
    at += Math.floor((samples * kilobits * 125) / rate) + ((rates >> 1) & 1);
  }
  if (at === bytes.length && seconds > 0) return Math.round(seconds * 1000);
}

export function parseClip(value: unknown) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_CLIP_BYTES / 3) * 4) return;
  let raw: string;
  try {
    raw = atob(value);
  } catch {
    return;
  }
  if (raw.length > MAX_CLIP_BYTES || btoa(raw) !== value) return;
  const audio = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const milliseconds = duration(audio);
  if (milliseconds) return { audio, milliseconds, size: audio.byteLength };
}
