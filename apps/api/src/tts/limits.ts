export const MAX_TEXT_CHARS = 300;
export const DEFAULT_LANGUAGE = 'id-ID';

export interface TtsInput {
  text: string;
  languageCode: string;
  voice: string;
  speakingRate: number;
}

export type ValidationResult =
  | { ok: true; value: TtsInput }
  | { ok: false; error: string };

export function normalizeText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export function validateTtsInput(body: unknown): ValidationResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Body harus berupa objek JSON.' };
  }
  const b = body as Record<string, unknown>;

  if (typeof b.text !== 'string') return { ok: false, error: 'Teks cue wajib diisi.' };
  const text = normalizeText(b.text);
  if (!text) return { ok: false, error: 'Teks cue wajib diisi.' };
  if (text.length > MAX_TEXT_CHARS) {
    return { ok: false, error: `Teks cue maksimal ${MAX_TEXT_CHARS} karakter.` };
  }

  const languageCode =
    typeof b.languageCode === 'string' && b.languageCode.trim()
      ? b.languageCode.trim()
      : DEFAULT_LANGUAGE;
  if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(languageCode)) {
    return { ok: false, error: 'Kode bahasa tidak valid.' };
  }

  const voice = typeof b.voice === 'string' ? b.voice.trim() : '';
  if (voice && !/^[A-Za-z0-9-]{1,64}$/.test(voice)) {
    return { ok: false, error: 'Nama voice tidak valid.' };
  }

  const rawRate =
    typeof b.speakingRate === 'number' && Number.isFinite(b.speakingRate) ? b.speakingRate : 1;
  const speakingRate = Math.min(1.5, Math.max(0.5, rawRate));

  return { ok: true, value: { text, languageCode, voice, speakingRate } };
}

export function exceedsBudget(usedAfter: number, limit: number): boolean {
  return usedAfter > limit;
}

export function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
