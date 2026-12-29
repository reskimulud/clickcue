import { Module } from '@nestjs/common';
import { AccountModule } from './accounts/account.module.js';
import { HealthController } from './health.controller.js';
import { McpModule } from './mcp/mcp.module.js';
import { TtsModule } from './tts/tts.module.js';

@Module({
  imports: [TtsModule, AccountModule, McpModule],
  controllers: [HealthController],
})
export class AppModule {}
