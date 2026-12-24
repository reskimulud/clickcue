import { sha256Hex } from './mcue';
import type { CueAudio } from './types';

export interface TtsRequest {
  text: string;
  languageCode: string;
  voice: string;
  speakingRate: number;
}

export function normalizeCueText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

/** Same inputs always produce the same cache key so IndexedDB and the server can reuse audio. */
export async function cueCacheKey(req: TtsRequest): Promise<string> {
  return sha256Hex(
    JSON.stringify([
      req.languageCode.trim(),
      req.voice.trim(),
      req.speakingRate.toFixed(2),
      normalizeCueText(req.text),
    ]),
  );
}

export async function synthesizeCue(req: TtsRequest): Promise<CueAudio> {
  const apiUrl = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001').replace(/\/$/, '');
  const text = normalizeCueText(req.text);
  if (!text) throw new Error('Teks cue wajib diisi.');
  if (text.length > 300) throw new Error('Teks cue maksimal 300 karakter.');

  let res: Response;
  try {
    res = await fetch(`${apiUrl}/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        languageCode: req.languageCode.trim() || 'id-ID',
        voice: req.voice.trim() || undefined,
        speakingRate: req.speakingRate,
      }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new Error(
      'Tidak bisa menghubungi server TTS. Pastikan API berjalan dan koneksi tersedia.',
    );
  }

  const data = (await res.json().catch(() => null)) as {
    audioBase64?: string;
    mimeType?: string;
    message?: string | string[];
  } | null;
  if (!res.ok) {
    const message = Array.isArray(data?.message) ? data.message.join(' ') : data?.message;
    throw new Error(message || `Permintaan TTS gagal (${res.status}).`);
  }
  if (!data?.audioBase64) throw new Error('Respons TTS tidak berisi audio.');
  return { base64: data.audioBase64, mimeType: data.mimeType ?? 'audio/mpeg' };
}
