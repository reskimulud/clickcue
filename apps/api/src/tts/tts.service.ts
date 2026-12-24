import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CounterStore, createCounterStore } from './counter.store';
import { exceedsBudget, intEnv, TtsInput } from './limits';

export interface TtsResult {
  audioBase64: string;
  mimeType: string;
}

@Injectable()
export class TtsService {
  private readonly logger = new Logger(TtsService.name);
  private readonly store: CounterStore = createCounterStore();
  private readonly apiKey = process.env.GOOGLE_TTS_API_KEY ?? '';
  private readonly rateLimit = intEnv('TTS_RATE_LIMIT', 30);
  private readonly rateWindowSeconds = intEnv('TTS_RATE_WINDOW_SECONDS', 600);
  private readonly dailyCharLimit = intEnv('TTS_DAILY_CHAR_LIMIT', 200_000);

  async synthesize(input: TtsInput, ip: string): Promise<TtsResult> {
    if (!this.apiKey) {
      throw new ServiceUnavailableException(
        'Layanan TTS belum dikonfigurasi (GOOGLE_TTS_API_KEY kosong).',
      );
    }

    await this.checkRateLimit(ip);
    await this.checkDailyBudget(input.text.length);

    const payload = {
      input: { text: input.text },
      voice: input.voice
        ? { languageCode: input.languageCode, name: input.voice }
        : { languageCode: input.languageCode },
      audioConfig: { audioEncoding: 'MP3', speakingRate: input.speakingRate },
    };

    let res: Response;
    try {
      res = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(this.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(20_000),
        },
      );
    } catch (err) {
      this.logger.warn(`Google TTS fetch gagal: ${(err as Error).message}`);
      throw new BadGatewayException('Tidak bisa menghubungi layanan TTS Google.');
    }

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 400);
      this.logger.warn(`Google TTS ${res.status}: ${detail}`);
      throw new BadGatewayException(
        'Permintaan TTS ditolak. Periksa kode bahasa atau nama voice, lalu coba lagi.',
      );
    }

    const data = (await res.json()) as { audioContent?: string };
    if (!data.audioContent) throw new BadGatewayException('Respons TTS tidak berisi audio.');
    return { audioBase64: data.audioContent, mimeType: 'audio/mpeg' };
  }

  private async checkRateLimit(ip: string): Promise<void> {
    const bucket = Math.floor(Date.now() / 1000 / this.rateWindowSeconds);
    const key = `cc:rl:${ip}:${bucket}`;
    try {
      const { count } = await this.store.incr(key, this.rateWindowSeconds * 2);
      if (count > this.rateLimit) {
        throw new HttpException(
          'Terlalu banyak permintaan TTS. Coba lagi beberapa menit lagi.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) throw err;
      this.logger.error(`Rate limit store gagal: ${(err as Error).message}`);
      throw new ServiceUnavailableException('Pembatas permintaan sedang tidak tersedia.');
    }
  }

  private async checkDailyBudget(chars: number): Promise<void> {
    const day = new Date().toISOString().slice(0, 10);
    try {
      const { count } = await this.store.incrBy(`cc:budget:${day}`, chars, 172_800);
      if (exceedsBudget(count, this.dailyCharLimit)) {
        throw new HttpException(
          'Kuota TTS harian sudah habis. Cue yang sudah pernah dibuat tetap bisa dipakai.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) throw err;
      this.logger.error(`Budget store gagal: ${(err as Error).message}`);
      throw new ServiceUnavailableException('Pembatas kuota sedang tidak tersedia.');
    }
  }
}
