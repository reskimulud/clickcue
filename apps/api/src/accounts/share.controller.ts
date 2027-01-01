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
import { AccountExceptionFilter } from './account-exception.filter.js';
import {
  AccountGuard,
  CurrentSession,
  OwnerGuard,
  ProjectRateGuard,
  SyncGuard,
} from './account.guard.js';
import type { AccountSession } from './account.model.js';
import { CreateSharePipe, type CreateShareDto } from './share.dto.js';
import { SharedReadGuard, ShareId, SharingGuard } from './share.guard.js';
import { ShareService } from './share.service.js';

@Controller('account/projects/:id/shares')
@UseFilters(AccountExceptionFilter)
@UseGuards(SharingGuard, AccountGuard, OwnerGuard, ProjectRateGuard)
export class ShareController {
  constructor(@Inject(ShareService) private readonly shares: ShareService) {}

  @Post()
  @UseGuards(SyncGuard)
  @HttpCode(200)
  create(
    @CurrentSession() session: AccountSession,
    @Param('id') id: string,
    @Body(CreateSharePipe) input: CreateShareDto,
  ) {
    return this.shares.create(session.user.id, id, input);
  }

  @Get()
  list(@CurrentSession() session: AccountSession, @Param('id') id: string) {
    return this.shares.list(session.user.id, id);
  }

  @Post(':share/delete')
  @HttpCode(200)
  revoke(
    @CurrentSession() session: AccountSession,
    @Param('id') id: string,
    @Param('share') share: string,
  ) {
    return this.shares.revoke(session.user.id, id, share);
  }
}

@Controller('account/shared')
@UseFilters(AccountExceptionFilter)
@UseGuards(SharingGuard, SharedReadGuard)
export class SharedController {
  constructor(@Inject(ShareService) private readonly shares: ShareService) {}

  @Get()
  read(@ShareId() id: string) {
    return this.shares.read(id);
  }

  @Get('clips/:hash')
  clip(@ShareId() id: string, @Param('hash') hash: string) {
    return this.shares.clip(id, hash);
  }
}
