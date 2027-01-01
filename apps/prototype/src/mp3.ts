import { base64ToBytes } from '../../web/src/lib/mcue';

// Kilobits per second and samples per second, by the numbers in a frame header.
const BITRATES_1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const RATES: Record<number, number[]> = {
  0: [11025, 12000, 8000],
  2: [22050, 24000, 16000],
  3: [44100, 48000, 32000],
};

/**
 * The length of an MP3 file, added up from its frames. A server has no audio
 * decoder, and the length is all it needs. The result is 0 without any frame.
 */
export function mp3Milliseconds(base64: string): number {
  const bytes = base64ToBytes(base64);
  let at = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33)
    at = 10 + bytes.slice(6, 10).reduce((size, byte) => (size << 7) | (byte & 0x7f), 0);
  let seconds = 0;
  while (at + 4 <= bytes.length) {
    const [sync, head, rates] = bytes.subarray(at, at + 3);
    const version = (head >> 3) & 3;
    const rate = RATES[version]?.[(rates >> 2) & 3];
    const kilobits = (version === 3 ? BITRATES_1 : BITRATES_2)[rates >> 4];
    if (sync !== 0xff || (head & 0xe6) !== 0xe2 || !rate || !kilobits) {
      at += 1;
      continue;
    }
    const samples = version === 3 ? 1152 : 576;
    seconds += samples / rate;
    at += Math.floor((samples * kilobits * 125) / rate) + ((rates >> 1) & 1);
  }
  return Math.round(seconds * 1000);
}
