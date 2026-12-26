import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Inject,
  Logger,
  Post,
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { validateTtsInput } from './limits.js';
import { TtsService } from './tts.service.js';

@Controller()
export class TtsController {
  private readonly logger = new Logger(TtsController.name);

  // Explicit @Inject keeps DI working under tsx/esbuild dev, which skips decorator metadata.
  constructor(@Inject(TtsService) private readonly tts: TtsService) {}

  @Post('tts')
  @HttpCode(200)
  async synthesize(@Body() body: unknown, @Req() req: FastifyRequest) {
    const rawChars =
      typeof (body as { text?: unknown })?.text === 'string'
        ? (body as { text: string }).text.length
        : 0;
    this.logger.log(`POST /tts ip=${req.ip} chars=${rawChars}`);

    const parsed = validateTtsInput(body);
    if (!parsed.ok) {
      this.logger.warn(`400 ${parsed.error} ip=${req.ip}`);
      throw new BadRequestException(parsed.error);
    }
    return this.tts.synthesize(parsed.value, req.ip);
  }
}
