import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createCounterStore } from './counter.store.js';
import type { CounterStore } from './counter.store.js';
import { exceedsBudget, intEnv } from './limits.js';
import type { TtsInput } from './limits.js';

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
      this.logger.error('503 GOOGLE_TTS_API_KEY is not set');
      throw new ServiceUnavailableException('Voice service is not configured.');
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
      this.logger.warn(`502 Google TTS fetch failed: ${(err as Error).message}`);
      throw new BadGatewayException('Could not reach the voice service.');
    }

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 400);
      this.logger.warn(`502 Google TTS HTTP ${res.status}: ${detail}`);
      throw new BadGatewayException('Voice request failed. Try again.');
    }

    const data = (await res.json()) as { audioContent?: string };
    if (!data.audioContent) {
      this.logger.warn('502 Google TTS returned no audioContent');
      throw new BadGatewayException('No audio received. Try again.');
    }
    this.logger.log(`200 tts ok chars=${input.text.length} audioChars=${data.audioContent.length}`);
    return { audioBase64: data.audioContent, mimeType: 'audio/mpeg' };
  }

  private async checkRateLimit(ip: string): Promise<void> {
    const bucket = Math.floor(Date.now() / 1000 / this.rateWindowSeconds);
    const key = `cc:rl:${ip}:${bucket}`;
    try {
      const { count } = await this.store.incr(key, this.rateWindowSeconds * 2);
      if (count > this.rateLimit) {
        this.logger.warn(`429 rate limit exceeded ip=${ip} count=${count} limit=${this.rateLimit}`);
        throw new HttpException(
          'Too many requests. Try again in a few minutes.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) throw err;
      this.logger.error(`503 rate limit store failed: ${(err as Error).message}`);
      throw new ServiceUnavailableException('Service temporarily unavailable.');
    }
  }

  private async checkDailyBudget(chars: number): Promise<void> {
    const day = new Date().toISOString().slice(0, 10);
    try {
      const { count } = await this.store.incrBy(`cc:budget:${day}`, chars, 172_800);
      if (exceedsBudget(count, this.dailyCharLimit)) {
        this.logger.warn(
          `429 daily budget exceeded used=${count} limit=${this.dailyCharLimit}`,
        );
        throw new HttpException(
          'Daily voice quota reached. Try again tomorrow.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) throw err;
      this.logger.error(`503 budget store failed: ${(err as Error).message}`);
      throw new ServiceUnavailableException('Service temporarily unavailable.');
    }
  }
}
