import { BadRequestException, Body, Controller, HttpCode, Inject, Post, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { validateTtsInput } from './limits.js';
import { TtsService } from './tts.service.js';

@Controller()
export class TtsController {
  // Explicit @Inject keeps DI working under tsx/esbuild dev, which skips decorator metadata.
  constructor(@Inject(TtsService) private readonly tts: TtsService) {}

  @Post('tts')
  @HttpCode(200)
  async synthesize(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = validateTtsInput(body);
    if (!parsed.ok) throw new BadRequestException(parsed.error);
    return this.tts.synthesize(parsed.value, req.ip);
  }
}
