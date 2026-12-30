import {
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
import {
  AccountGuard,
  CurrentSession,
  OwnerGuard,
  ProjectRateGuard,
} from '../accounts/account.guard.js';
import type { AccountSession } from '../accounts/account.model.js';
import { DraftService } from './draft.service.js';
import { McpGuard } from './mcp.guard.js';

@Controller('account/projects/:id/drafts')
@UseFilters(AccountExceptionFilter)
@UseGuards(McpGuard, AccountGuard, OwnerGuard, ProjectRateGuard)
export class DraftController {
  constructor(@Inject(DraftService) private readonly drafts: DraftService) {}

  @Get()
  list(@CurrentSession() session: AccountSession, @Param('id') id: string) {
    return this.drafts.waiting(session.user.id, id);
  }

  @Get(':digest/speech/:offset')
  recordings(
    @CurrentSession() session: AccountSession,
    @Param('id') id: string,
    @Param('digest') digest: string,
    @Param('offset') offset: string,
  ) {
    return this.drafts.recordings(session.user.id, id, digest, offset);
  }

  @Post(':digest/answer')
  @HttpCode(200)
  answer(
    @CurrentSession() session: AccountSession,
    @Param('id') id: string,
    @Param('digest') digest: string,
  ) {
    return this.drafts.answer(session.user.id, id, digest);
  }
}
