import { Controller, Get, Header, Headers, HttpCode, Inject, UseFilters } from '@nestjs/common';
import { AccountExceptionFilter } from './account-exception.filter.js';
import { MaintenanceService } from './maintenance.service.js';

@Controller('internal')
@UseFilters(AccountExceptionFilter)
export class MaintenanceController {
  constructor(@Inject(MaintenanceService) private readonly maintenance: MaintenanceService) {}

  @Get('account-cleanup')
  @Header('cache-control', 'private, no-store')
  @HttpCode(204)
  cleanup(@Headers('authorization') authorization?: string) {
    return this.maintenance.cleanup(authorization);
  }
}
