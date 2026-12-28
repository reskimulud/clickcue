import { randomUUID } from 'node:crypto';
import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AccountDatabase } from './account-database.js';
import type { CreateProjectDto } from './account.dto.js';
import type { OwnedProject } from './account.model.js';

const select = { id: true, localId: true };

@Injectable()
export class ProjectService {
  constructor(@Inject(AccountDatabase) private readonly store: AccountDatabase) {}

  list(userId: string): Promise<OwnedProject[]> {
    return this.store.required.client.project.findMany({ where: { userId }, select });
  }

  async find(userId: string, id: string): Promise<OwnedProject> {
    const row = await this.store.required.client.project.findFirst({
      where: { id, userId },
      select,
    });
    if (!row) throw new NotFoundException({ code: 'PROJECT_NOT_FOUND' });
    return row;
  }

  create(userId: string, { localId }: CreateProjectDto): Promise<OwnedProject> {
    // Serialize quota checks and creation for this owner only, including across API replicas.
    return this.store.required.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
      const where = { userId_localId: { userId, localId } };
      const existing = await tx.project.findUnique({ where, select });
      if (existing) return existing;
      if ((await tx.project.count({ where: { userId } })) >= 50)
        throw new ForbiddenException({ code: 'TOO_MANY_SONGS' });
      return tx.project.create({ data: { id: randomUUID(), userId, localId }, select });
    });
  }
}
