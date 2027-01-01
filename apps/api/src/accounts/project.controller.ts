import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { AccountExceptionFilter } from './account-exception.filter.js';
import { CreateProjectPipe, type CreateProjectDto } from './account.dto.js';
import {
  AccountGuard,
  CurrentSession,
  OwnerGuard,
  ProjectRateGuard,
  SyncGuard,
} from './account.guard.js';
import type { AccountSession } from './account.model.js';
import { ProjectService } from './project.service.js';
import {
  ClipPipe,
  RevisionPipe,
  type UploadClipDto,
  type SaveRevisionDto,
} from './revision.dto.js';
import { RevisionService } from './revision.service.js';

@Controller('account/projects')
@UseFilters(AccountExceptionFilter)
@UseGuards(SyncGuard, AccountGuard, OwnerGuard, ProjectRateGuard)
export class ProjectController {
  constructor(
    @Inject(ProjectService) private readonly projects: ProjectService,
    @Inject(RevisionService) private readonly revisions: RevisionService,
  ) {}

  @Get()
  list(@CurrentSession() session: AccountSession) {
    return this.projects.list(session.user.id);
  }

  @Get(':id')
  find(@CurrentSession() session: AccountSession, @Param('id') id: string) {
    if (!/^[\w-]{1,128}$/.test(id)) throw new NotFoundException();
    return this.projects.find(session.user.id, id);
  }

  @Post()
  @HttpCode(200)
  create(
    @CurrentSession() session: AccountSession,
    @Body(CreateProjectPipe) input: CreateProjectDto,
  ) {
    return this.projects.create(session.user.id, input);
  }

  @Post(':id/delete')
  @HttpCode(200)
  remove(@CurrentSession() session: AccountSession, @Param('id') id: string) {
    return this.projects.remove(session.user.id, id);
  }

  @Post(':id/revisions')
  @HttpCode(200)
  save(
    @CurrentSession() session: AccountSession,
    @Param('id') id: string,
    @Body(RevisionPipe) input: SaveRevisionDto,
  ) {
    return this.revisions.save(session.user.id, id, input);
  }

  @Get(':id/revisions/:revision')
  revision(
    @CurrentSession() session: AccountSession,
    @Param('id') id: string,
    @Param('revision') revision: string,
  ) {
    return this.revisions.read(session.user.id, id, revision);
  }

  @Post(':id/clips')
  @HttpCode(200)
  upload(
    @CurrentSession() session: AccountSession,
    @Param('id') id: string,
    @Body(ClipPipe) clip: UploadClipDto,
  ) {
    return this.revisions.upload(session.user.id, id, clip);
  }

  @Get(':id/clips/:hash')
  clip(
    @CurrentSession() session: AccountSession,
    @Param('id') id: string,
    @Param('hash') hash: string,
  ) {
    return this.revisions.clip(session.user.id, id, hash);
  }
}
