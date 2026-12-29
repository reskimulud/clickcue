import { createHash, randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hashPattern, SONG_SCHEMA, toCloudSong } from '../contracts/song.js';
import { AccountDatabase } from './account-database.js';
import type { CreateShareDto } from './share.dto.js';
import type { CreatedShare, ShareSummary, SharedSong } from './share.model.js';
import { StorageService } from './storage.service.js';

const summary = { id: true, createdAt: true, expiresAt: true };
const maxLinks = 20;
const day = 86400000;

@Injectable()
export class ShareService {
  constructor(
    @Inject(AccountDatabase) private readonly store: AccountDatabase,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  create(userId: string, projectId: string, input: CreateShareDto): Promise<CreatedShare> {
    return this.store.required.client.$transaction(async (tx) => {
      // Serialize the count and insert with all other saves and link changes.
      await this.storage.lockProject(tx, userId, projectId);
      const revision = await tx.revision.findUnique({
        where: { projectId_id: { projectId, id: input.revision } },
        select: { schema: true },
      });
      if (!revision) throw new NotFoundException({ code: 'REVISION_NOT_FOUND' });
      if (revision.schema !== SONG_SCHEMA) throw new ConflictException({ code: 'OUTDATED' });
      const createdAt = new Date();
      const count = await tx.share.count({ where: { projectId, expiresAt: { gt: createdAt } } });
      if (count >= maxLinks) throw new ForbiddenException({ code: 'TOO_MANY_LINKS' });
      const code = randomBytes(24).toString('base64url');
      const id = createHash('sha256').update(code).digest('hex');
      const expiresAt = new Date(createdAt.getTime() + input.days * day);
      const link = await tx.share.create({
        data: { id, projectId, revisionId: input.revision, createdAt, expiresAt },
        select: summary,
      });
      await this.storage.refreshSharePins(tx, [projectId]);
      return { ...link, code };
    });
  }

  async list(userId: string, projectId: string): Promise<ShareSummary[]> {
    const db = this.store.required.client;
    const project = await db.project.findFirst({
      where: { id: projectId, userId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException({ code: 'PROJECT_NOT_FOUND' });
    return db.share.findMany({
      where: { projectId, expiresAt: { gt: new Date() } },
      select: summary,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  revoke(userId: string, projectId: string, id: string) {
    return this.store.required.client.$transaction(async (tx) => {
      await this.storage.lockProject(tx, userId, projectId);
      const { count } = await tx.share.deleteMany({ where: { id, projectId } });
      if (count) await this.storage.refreshSharePins(tx, [projectId]);
      return { success: true };
    });
  }

  async read(id: string): Promise<SharedSong> {
    const [row] = await this.store.required.client.$queryRaw<SharedSong[]>`
      SELECT s."expiresAt", r.schema, r.content
      FROM "share" s JOIN revision r ON r."projectId" = s."projectId" AND r.id = s."revisionId"
      WHERE s.id = ${id} AND s."expiresAt" > now()`;
    if (!row) throw new NotFoundException({ code: 'SHARE_NOT_FOUND' });
    if (row.schema !== SONG_SCHEMA) throw new ConflictException({ code: 'OUTDATED' });
    return {
      schema: row.schema,
      expiresAt: row.expiresAt,
      content: toCloudSong(row.content.song, row.content.clips),
    };
  }

  async clip(id: string, hash: string) {
    // Recheck expiry and membership in one statement for every MP3. Knowing
    // a hash from another version of this project grants no access to it.
    if (!hashPattern.test(hash)) throw new NotFoundException({ code: 'SHARE_NOT_FOUND' });
    const [clip] = await this.store.required.client.$queryRaw<{ audio: Uint8Array }[]>`
      SELECT c.audio FROM "share" s
      JOIN revision r ON r."projectId" = s."projectId" AND r.id = s."revisionId"
      JOIN clip c ON c."projectId" = s."projectId" AND c.hash = ${hash}
      WHERE s.id = ${id} AND s."expiresAt" > now() AND r.schema = ${SONG_SCHEMA}
        AND EXISTS (SELECT 1 FROM jsonb_each_text(r.content->'clips') WHERE value = c.hash)`;
    if (!clip) throw new NotFoundException({ code: 'SHARE_NOT_FOUND' });
    return { base64: Buffer.from(clip.audio).toString('base64') };
  }
}
