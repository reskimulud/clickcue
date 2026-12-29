import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AccountDatabase } from '../accounts/account-database.js';
import type { AccountSession } from '../accounts/account.model.js';
import { MaintenanceService } from '../accounts/maintenance.service.js';
import type { ConnectionDto } from './mcp.dto.js';
import {
  ACCESS_SECONDS,
  DRAFT_SCOPE,
  READ_SCOPE,
  assistantPermissions,
  type Access,
  type Connection,
} from './mcp.model.js';

@Injectable()
export class ConnectionService {
  constructor(
    @Inject(AccountDatabase) private readonly store: AccountDatabase,
    @Inject(MaintenanceService) private readonly maintenance: MaintenanceService,
  ) {}

  connect(session: AccountSession, input: ConnectionDto) {
    const userId = session.user.id;
    const { client: clientId, drafts, speech, songs } = input;
    const enabled = assistantPermissions(drafts, speech);
    if (drafts !== enabled.drafts || speech !== enabled.speech)
      throw new UnprocessableEntityException({ code: 'INVALID_ASSISTANT' });
    return this.store.required.client.$transaction(async (tx) => {
      // Serialize replacement with other choices by this musician.
      await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
      const now = Date.now();
      const live = await tx.session.findFirst({
        where: { id: session.id, userId, expiresAt: { gt: new Date(now) } },
        select: { expiresAt: true },
      });
      if (!live) throw new UnauthorizedException();
      const consent = await tx.oauthConsent.findFirst({
        where: {
          clientId,
          userId,
          client: { OR: [{ disabled: false }, { disabled: null }] },
          scopes: { hasEvery: drafts ? [READ_SCOPE, DRAFT_SCOPE] : [READ_SCOPE] },
        },
        select: { id: true },
      });
      if (!consent) throw new UnprocessableEntityException({ code: 'INVALID_ASSISTANT' });
      const count = await tx.project.count({
        where: { userId, id: { in: songs }, head: { not: '' } },
      });
      if (count !== songs.length) throw new NotFoundException({ code: 'PROJECT_NOT_FOUND' });
      const expiresAt = new Date(Math.min(live.expiresAt.getTime(), now + ACCESS_SECONDS * 1000));
      await tx.assistant.deleteMany({ where: { userId, clientId } });
      return tx.assistant.create({
        data: {
          id: randomUUID(),
          userId,
          clientId,
          sessionId: session.id,
          drafts,
          speech,
          expiresAt,
          songs: { create: songs.map((projectId) => ({ projectId })) },
        },
        select: { id: true },
      });
    });
  }

  async list(userId: string): Promise<Connection[]> {
    const expiresAt = { gt: new Date() };
    const rows = await this.store.required.client.assistant.findMany({
      where: { userId, expiresAt, session: { userId, expiresAt } },
      select: {
        id: true,
        clientId: true,
        client: { select: { name: true } },
        drafts: true,
        speech: true,
        characters: true,
        expiresAt: true,
        songs: {
          where: { project: { userId, head: { not: '' } } },
          select: { project: { select: { title: true } } },
        },
      },
      orderBy: { expiresAt: 'asc' },
    });
    return rows.map(({ clientId, client, songs, ...data }) => ({
      ...data,
      ...assistantPermissions(data.drafts, data.speech),
      client: clientId,
      name: client.name ?? '',
      songs: songs.map((row) => row.project.title),
    }));
  }

  async disconnect(userId: string, id: string) {
    await this.store.required.client.assistant.deleteMany({ where: { userId, id } });
    return { success: true };
  }

  // Even a verified bearer token cannot replace the saved choice or its live session.
  async admit(
    userId: string,
    clientId: string,
    scope: string,
  ): Promise<Access | 'busy' | undefined> {
    const scopes = scope.split(' ');
    if (!scopes.includes(READ_SCOPE)) return;
    const expiresAt = { gt: new Date() };
    const row = await this.store.required.client.assistant.findFirst({
      where: {
        userId,
        clientId,
        expiresAt,
        session: { userId, expiresAt },
        client: { OR: [{ disabled: false }, { disabled: null }] },
      },
      select: {
        id: true,
        client: { select: { name: true } },
        drafts: true,
        speech: true,
        songs: { where: { project: { userId, head: { not: '' } } }, select: { projectId: true } },
      },
    });
    if (!row?.songs.length) return;
    if (!(await this.maintenance.allowed('mcpClient', JSON.stringify([userId, clientId]))))
      return 'busy';
    const drafts = row.drafts && scopes.includes(DRAFT_SCOPE);
    return {
      id: row.id,
      userId,
      clientId,
      name: row.client.name ?? '',
      projects: row.songs.map((s) => s.projectId),
      ...assistantPermissions(drafts, row.speech),
    };
  }
}
