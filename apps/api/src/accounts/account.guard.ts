import {
  createParamDecorator,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  UnsupportedMediaTypeException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { blockedPreview } from './account-database.js';
import type { AccountSession } from './account.model.js';
import { AccountService } from './account.service.js';
import { MaintenanceService } from './maintenance.service.js';

@Injectable()
export class SyncGuard implements CanActivate {
  canActivate() {
    if (process.env.SYNC_ENABLED !== 'true' || blockedPreview(process.env))
      throw new NotFoundException();
    return true;
  }
}

export function rateLimited(context: ExecutionContext): never {
  context.switchToHttp().getResponse<FastifyReply>().header('retry-after', '60');
  throw new HttpException({ code: 'RATE_LIMIT' }, 429);
}

@Injectable()
export class AccountGuard implements CanActivate {
  constructor(
    @Inject(AccountService) private readonly accounts: AccountService,
    @Inject(MaintenanceService) private readonly maintenance: MaintenanceService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const http = context.switchToHttp();
    const req = http.getRequest<FastifyRequest>();
    const origin = this.accounts.origin;
    const post = req.method === 'POST';
    if (!post && req.method !== 'GET') throw new NotFoundException();
    if ((post || req.headers.origin) && req.headers.origin !== origin)
      throw new ForbiddenException();
    if (post && req.headers['content-type']?.split(';')[0] !== 'application/json')
      throw new UnsupportedMediaTypeException();

    if (!(await this.maintenance.allowed('account', req.ip))) rateLimited(context);
    return true;
  }
}

type OwnerRequest = FastifyRequest & { accountSession: AccountSession };

@Injectable()
export class OwnerGuard implements CanActivate {
  constructor(@Inject(AccountService) private readonly accounts: AccountService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<OwnerRequest>();
    const expected = request.headers['x-clickcue-account'];
    request.accountSession = await this.accounts.requireOwner(
      request.headers.cookie ?? '',
      typeof expected === 'string' ? expected : undefined,
    );
    return true;
  }
}

@Injectable()
export class ProjectRateGuard implements CanActivate {
  constructor(@Inject(MaintenanceService) private readonly maintenance: MaintenanceService) {}

  async canActivate(context: ExecutionContext) {
    const { accountSession } = context.switchToHttp().getRequest<OwnerRequest>();
    if (!(await this.maintenance.allowed('sync', accountSession.user.id))) rateLimited(context);
    return true;
  }
}

export const CurrentSession = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<OwnerRequest>().accountSession,
);
