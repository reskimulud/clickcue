import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { AccountExceptionFilter } from '../accounts/account-exception.filter.js';
import { AccountGuard, CurrentSession, OwnerGuard } from '../accounts/account.guard.js';
import type { AccountSession } from '../accounts/account.model.js';
import { ConnectionService } from './connection.service.js';
import { ConnectionPipe, type ConnectionDto } from './mcp.dto.js';
import { McpGuard } from './mcp.guard.js';

@Controller('account/assistants')
@UseFilters(AccountExceptionFilter)
@UseGuards(McpGuard, AccountGuard, OwnerGuard)
export class ConnectionController {
  constructor(@Inject(ConnectionService) private readonly connections: ConnectionService) {}

  @Get()
  list(@CurrentSession() session: AccountSession) {
    return this.connections.list(session.user.id);
  }

  @Post()
  @HttpCode(200)
  connect(@CurrentSession() session: AccountSession, @Body(ConnectionPipe) input: ConnectionDto) {
    return this.connections.connect(session, input);
  }

  @Post(':id/delete')
  @HttpCode(200)
  disconnect(@CurrentSession() session: AccountSession, @Param('id') id: string) {
    return this.connections.disconnect(session.user.id, id);
  }
}
