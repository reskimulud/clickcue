import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { AccountModule, privateResponse } from '../accounts/account.module.js';
import { TtsModule } from '../tts/tts.module.js';
import { SpeechService } from './speech.service.js';
import { ConnectionController } from './connection.controller.js';
import { ConnectionService } from './connection.service.js';
import { DraftController } from './draft.controller.js';
import { DraftService } from './draft.service.js';
import { McpController } from './mcp.controller.js';
import { McpService } from './mcp.service.js';
import { McpGuard } from './mcp.guard.js';
import { ClientMetadata } from './provider.js';

@Module({
  imports: [AccountModule, TtsModule],
  controllers: [McpController, ConnectionController, DraftController],
  providers: [DraftService, SpeechService, McpGuard, McpService, ConnectionService, ClientMetadata],
})
export class McpModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(privateResponse).forRoutes('mcp', '.well-known/*path');
  }
}
