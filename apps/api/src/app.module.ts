import { Module } from '@nestjs/common';
import { AccountController } from './accounts/account.controller.js';
import { AccountDatabase } from './accounts/account-database.js';
import { HealthController } from './health.controller.js';
import { TtsModule } from './tts/tts.module.js';

@Module({
  imports: [TtsModule],
  providers: [AccountDatabase],
  controllers: [HealthController, AccountController],
})
export class AppModule {}
