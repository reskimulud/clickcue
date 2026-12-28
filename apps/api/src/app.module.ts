import { Module } from '@nestjs/common';
import { AccountDatabase } from './accounts/account-database.js';
import { HealthController } from './health.controller.js';
import { TtsModule } from './tts/tts.module.js';

@Module({
  imports: [TtsModule],
  providers: [AccountDatabase],
  controllers: [HealthController],
})
export class AppModule {}
