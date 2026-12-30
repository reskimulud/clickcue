import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { blockedPreview } from '../accounts/account-database.js';
import { rateLimited } from '../accounts/account.guard.js';
import { AccountService } from '../accounts/account.service.js';
import { MaintenanceService } from '../accounts/maintenance.service.js';

@Injectable()
export class McpGuard implements CanActivate {
  constructor(
    @Inject(AccountService) private readonly accounts: AccountService,
    @Inject(MaintenanceService) private readonly maintenance: MaintenanceService,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (
      process.env.MCP_ENABLED !== 'true' ||
      process.env.SYNC_ENABLED !== 'true' ||
      blockedPreview(process.env)
    )
      throw new NotFoundException();
    const req = context.switchToHttp().getRequest<FastifyRequest>();
    const origin = this.accounts.origin;
    if (!(await this.maintenance.allowed('mcpAddress', req.ip))) rateLimited(context);
    if (req.headers.origin && req.headers.origin !== origin) throw new ForbiddenException();
    return true;
  }
}
