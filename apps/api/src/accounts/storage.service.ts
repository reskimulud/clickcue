import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AccountDatabase } from './account-database.js';

const limitBytes = 32 * 1024 * 1024;
const historyLength = 50;
const uploadGrace = 24 * 60 * 60 * 1000;

@Injectable()
export class StorageService {
  constructor(@Inject(AccountDatabase) private readonly store: AccountDatabase) {}

  // Writers take the owner's lock before the project lock. Count the rows that
  // would commit, so retries, pruning and cascading deletes need no counter repair.
  async checkStorage(tx: Prisma.TransactionClient, userId: string) {
    const [{ bytes }] = await tx.$queryRaw<{ bytes: bigint }[]>`
      SELECT COALESCE(sum(size), 0) AS bytes FROM (
        SELECT r.size FROM revision r JOIN project p ON p.id = r."projectId"
        WHERE p."userId" = ${userId}
        UNION ALL
        SELECT c.size FROM clip c JOIN project p ON p.id = c."projectId"
        WHERE p."userId" = ${userId}
      ) AS stored`;
    if (bytes > limitBytes)
      throw new ForbiddenException({
        code: 'STORAGE_QUOTA_EXCEEDED',
        limitBytes,
        overByBytes: Number(bytes) - limitBytes,
      });
  }

  // Call only after locking the projects. Rank before excluding the head and
  // time-based pins so a burst of conflicts can never evict the current song.
  async pruneVersions(tx: Prisma.TransactionClient, ids: string[]) {
    await tx.$executeRaw`
      WITH ranked AS (
        SELECT "projectId", id, row_number() OVER (
          PARTITION BY "projectId" ORDER BY "createdAt" DESC, id DESC
        ) AS position
        FROM revision WHERE "projectId" = ANY(${ids}::text[])
      )
      DELETE FROM revision r USING ranked, project p
      WHERE r."projectId" = ranked."projectId" AND r.id = ranked.id
        AND p.id = r."projectId" AND r.id <> p.head AND ranked.position > ${historyLength}
        AND (r."keptUntil" IS NULL OR r."keptUntil" <= now())
        AND (r."sharedUntil" IS NULL OR r."sharedUntil" <= now())`;
  }

  async cleanup() {
    const db = this.store.required.client;
    const cutoff = new Date(Date.now() - uploadGrace);
    let cursor = '';
    for (;;) {
      const last = await db.$transaction(async (tx) => {
        // A separate statement after FOR UPDATE sees every save committed before
        // we acquired the lock. Busy songs wait for the next sweep.
        const projects = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM project p WHERE id > ${cursor} AND (
            EXISTS (SELECT 1 FROM clip WHERE "projectId" = p.id AND "createdAt" <= ${cutoff})
            OR EXISTS (SELECT 1 FROM revision WHERE "projectId" = p.id OFFSET ${historyLength})
          ) ORDER BY id LIMIT 25 FOR UPDATE SKIP LOCKED`;
        if (!projects.length) return;
        const ids = projects.map((p) => p.id);
        await this.pruneVersions(tx, ids);
        await tx.$executeRaw`
          WITH referenced AS (
            SELECT r."projectId", c.value AS hash
            FROM revision r, LATERAL jsonb_each_text(r.content->'clips') c
            WHERE r."projectId" = ANY(${ids}::text[])
          )
          DELETE FROM clip c WHERE c."projectId" = ANY(${ids}::text[])
            AND c."createdAt" <= ${cutoff}
            AND NOT EXISTS (SELECT 1 FROM referenced r
              WHERE r."projectId" = c."projectId" AND r.hash = c.hash)`;
        return ids.at(-1);
      });
      if (!last) return;
      cursor = last;
    }
  }
}
