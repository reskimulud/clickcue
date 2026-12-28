import { Module } from '@nestjs/common';
import { AccountModule } from './accounts/account.module.js';
import { HealthController } from './health.controller.js';
import { TtsModule } from './tts/tts.module.js';

@Module({
  imports: [TtsModule, AccountModule],
  controllers: [HealthController],
})
export class AppModule {}
