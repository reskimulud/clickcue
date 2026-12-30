import { createHash } from 'node:crypto';
import {
  createParamDecorator,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { blockedPreview } from './account-database.js';
import { rateLimited } from './account.guard.js';
import { AccountService } from './account.service.js';
import { MaintenanceService } from './maintenance.service.js';

@Injectable()
export class SharingGuard implements CanActivate {
  canActivate() {
    if (process.env.SHARING_ENABLED !== 'true' || blockedPreview(process.env))
      throw new NotFoundException();
    return true;
  }
}

type ShareRequest = FastifyRequest & { shareId: string };

@Injectable()
export class SharedReadGuard implements CanActivate {
  constructor(
    @Inject(AccountService) private readonly accounts: AccountService,
    @Inject(MaintenanceService) private readonly maintenance: MaintenanceService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<ShareRequest>();
    const origin = this.accounts.origin;
    if (req.method !== 'GET') throw new NotFoundException();
    if (req.headers.origin && req.headers.origin !== origin) throw new ForbiddenException();
    if (!(await this.maintenance.allowed('shareAddress', req.ip))) rateLimited(context);
    const code = req.headers['x-clickcue-share'];
    if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(code))
      throw new NotFoundException({ code: 'SHARE_NOT_FOUND' });
    req.shareId = createHash('sha256').update(code).digest('hex');
    if (!(await this.maintenance.allowed('shareLink', req.shareId))) rateLimited(context);
    return true;
  }
}

export const ShareId = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<ShareRequest>().shareId,
);
