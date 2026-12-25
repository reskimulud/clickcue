import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { TtsModule } from './tts/tts.module.js';

@Module({
  imports: [TtsModule],
  controllers: [HealthController],
})
export class AppModule {}
