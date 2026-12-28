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
import { AccountGuard, CurrentSession, OwnerGuard } from './account.guard.js';
import type { AccountSession } from './account.model.js';
import { ProjectService } from './project.service.js';

@Controller('account/projects')
@UseFilters(AccountExceptionFilter)
@UseGuards(AccountGuard, OwnerGuard)
export class ProjectController {
  constructor(@Inject(ProjectService) private readonly projects: ProjectService) {}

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
}
