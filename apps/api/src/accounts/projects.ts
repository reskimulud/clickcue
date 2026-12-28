import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { FastifyReply } from 'fastify';

const select = { id: true, localId: true };

export async function projectRequest(
  db: PrismaClient,
  userId: string,
  path: string,
  method: string,
  body: unknown,
  reply: FastifyReply,
) {
  if (method === 'GET') {
    if (path === '/projects')
      return reply.send(await db.project.findMany({ where: { userId }, select }));
    const id = path.slice('/projects/'.length);
    const row = await db.project.findFirst({ where: { id, userId }, select });
    return row ? reply.send(row) : reply.code(404).send({ code: 'PROJECT_NOT_FOUND' });
  }
  const localId = (body as { localId?: unknown } | null)?.localId;
  if (
    typeof localId !== 'string' ||
    !localId.trim() ||
    localId.length > 128 ||
    localId.includes('\0')
  )
    return reply.code(422).send({ code: 'INVALID_SONG' });

  // Serialize quota checks and creation for this owner only, including across API replicas.
  const project = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
    const where = { userId_localId: { userId, localId } };
    const existing = await tx.project.findUnique({ where, select });
    if (existing) return existing;
    if ((await tx.project.count({ where: { userId } })) >= 50) return;
    return tx.project.create({ data: { id: randomUUID(), userId, localId }, select });
  });
  return project ? reply.send(project) : reply.code(403).send({ code: 'TOO_MANY_SONGS' });
}
