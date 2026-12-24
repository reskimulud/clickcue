import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { TtsModule } from './tts/tts.module';

@Module({
  imports: [TtsModule],
  controllers: [HealthController],
})
export class AppModule {}
