import { isDeepStrictEqual } from 'node:util';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma, Project } from '@prisma/client';
import { MAX_SONG_CLIP_BYTES, SONG_SCHEMA } from '../contracts/song.js';
import { AccountDatabase } from './account-database.js';
import type { SaveRevisionDto, UploadClipDto } from './revision.dto.js';
import { StorageService } from './storage.service.js';

const conflictWindow = 30 * 86400000;

async function lockProject(tx: Prisma.TransactionClient, userId: string, id: string) {
  // Different songs still draw from one account budget.
  await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
  const [project] = await tx.$queryRaw<Pick<Project, 'head' | 'schema'>[]>`
    SELECT "head", "schema" FROM "project"
    WHERE "id" = ${id} AND "userId" = ${userId} FOR UPDATE`;
  if (!project) throw new NotFoundException({ code: 'PROJECT_NOT_FOUND' });
  return project;
}

async function checkClips(
  tx: Prisma.TransactionClient,
  projectId: string,
  clips: Record<string, string>,
) {
  const hashes = [...new Set(Object.values(clips))];
  if (!hashes.length) return;
  const rows = await tx.clip.findMany({
    where: { projectId, hash: { in: hashes } },
    select: { hash: true, size: true },
  });
  const found = new Set(rows.map((row) => row.hash));
  const missing = hashes.filter((hash) => !found.has(hash));
  if (missing.length) throw new UnprocessableEntityException({ code: 'MISSING_CLIPS', missing });
  if (rows.reduce((sum, row) => sum + row.size, 0) > MAX_SONG_CLIP_BYTES)
    throw new PayloadTooLargeException({ code: 'SONG_TOO_LARGE' });
}

@Injectable()
export class RevisionService {
  constructor(
    @Inject(AccountDatabase) private readonly store: AccountDatabase,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  async save(userId: string, projectId: string, input: SaveRevisionDto) {
    const { id, parent, resolved, schema, content } = input;
    const result = await this.store.required.client.$transaction(async (tx) => {
      const { head, schema: current } = await lockProject(tx, userId, projectId);
      if (current > schema) throw new ConflictException({ code: 'OUTDATED' });
      const existing = await tx.revision.findUnique({ where: { projectId_id: { projectId, id } } });
      if (existing) {
        if (
          existing.parent !== parent ||
          existing.resolved !== resolved ||
          existing.schema !== schema ||
          !isDeepStrictEqual(existing.content, content)
        )
          throw new ConflictException({ code: 'VERSION_ID_REUSED' });
        return { head, conflict: existing.conflict };
      }

      await checkClips(tx, projectId, content.clips);
      const conflict = parent !== head;
      const createdAt = new Date();
      const keptUntil = new Date(createdAt.getTime() + conflictWindow);
      if (head && (conflict || resolved)) {
        await tx.revision.update({
          where: { projectId_id: { projectId, id: head } },
          data: { keptUntil },
        });
      }
      if (!conflict) {
        await tx.project.update({
          where: { id: projectId, userId },
          data: { head: id, schema, title: content.song.title, updatedAt: createdAt },
        });
      }
      await tx.revision.create({
        data: {
          projectId,
          id,
          parent,
          resolved,
          schema,
          content,
          conflict,
          createdAt,
          keptUntil: conflict ? keptUntil : null,
        },
        select: { id: true },
      });
      await this.storage.pruneVersions(tx, [projectId]);
      await this.storage.checkStorage(tx, userId);
      return { head: conflict ? head : id, conflict };
    });
    // A thrown exception inside the transaction would discard the losing edit.
    if (result.conflict)
      throw new ConflictException({ code: 'VERSION_CONFLICT', head: result.head });
    return { head: result.head };
  }

  async read(userId: string, projectId: string, id: string) {
    const row = await this.store.required.client.revision.findFirst({
      where: { projectId, id, project: { userId } },
      select: { schema: true, createdAt: true, content: true },
    });
    if (!row) throw new NotFoundException({ code: 'REVISION_NOT_FOUND' });
    if (row.schema !== SONG_SCHEMA) throw new ConflictException({ code: 'OUTDATED' });
    return row;
  }

  upload(userId: string, projectId: string, clip: UploadClipDto) {
    return this.store.required.client.$transaction(async (tx) => {
      await lockProject(tx, userId, projectId);
      // Re-uploading an old hash restarts its grace period, even at quota.
      const { hash } = clip;
      const refreshed = await tx.clip.updateMany({
        where: { projectId, hash },
        data: { createdAt: new Date() },
      });
      if (!refreshed.count) {
        await tx.clip.create({ data: { projectId, ...clip }, select: { hash: true } });
        await this.storage.checkStorage(tx, userId);
      }
      return { hash };
    });
  }

  async clip(userId: string, projectId: string, hash: string) {
    const row = await this.store.required.client.clip.findFirst({
      where: { projectId, hash, project: { userId } },
      select: { audio: true },
    });
    if (!row) throw new NotFoundException({ code: 'CLIP_NOT_FOUND' });
    return { base64: Buffer.from(row.audio).toString('base64') };
  }
}
