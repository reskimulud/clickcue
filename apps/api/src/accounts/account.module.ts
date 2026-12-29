import type { IncomingMessage, ServerResponse } from 'node:http';
import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { AccountDatabase } from './account-database.js';
import { AccountController } from './account.controller.js';
import { AccountGuard, OwnerGuard, ProjectRateGuard } from './account.guard.js';
import { AccountService } from './account.service.js';
import { MaintenanceController } from './maintenance.controller.js';
import { MaintenanceService } from './maintenance.service.js';
import { ProjectController } from './project.controller.js';
import { RevisionService } from './revision.service.js';
import { ProjectService } from './project.service.js';
import { ShareController, SharedController } from './share.controller.js';
import { ShareService } from './share.service.js';
import { StorageService } from './storage.service.js';

export function privateResponse(_req: IncomingMessage, res: ServerResponse, next: () => void) {
  res.setHeader('cache-control', 'private, no-store');
  res.setHeader('referrer-policy', 'no-referrer');
  next();
}

@Module({
  controllers: [
    AccountController,
    ProjectController,
    ShareController,
    SharedController,
    MaintenanceController,
  ],
  exports: [AccountDatabase, AccountService, AccountGuard, OwnerGuard, MaintenanceService],
  providers: [
    AccountDatabase,
    AccountService,
    ProjectService,
    RevisionService,
    MaintenanceService,
    StorageService,
    ShareService,
    AccountGuard,
    OwnerGuard,
    ProjectRateGuard,
  ],
})
export class AccountModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Set privacy headers before routing, including for rejected requests.
    consumer.apply(privateResponse).forRoutes('account/*path');
  }
}
