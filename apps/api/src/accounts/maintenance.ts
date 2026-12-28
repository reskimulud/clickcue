import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

export async function allowed(db: PrismaClient, secret: string, address: string) {
  const minute = Math.floor(Date.now() / 60_000);
  // Rotate the bucket ID each minute and keep the raw address out of storage.
  const id = createHmac('sha256', secret).update(`account:${minute}:${address}`).digest('hex');
  const bucket = await db.accountLimit.upsert({
    where: { id },
    create: { id, count: 1, expiresAt: new Date((minute + 1) * 60_000) },
    update: { count: { increment: 1 } },
  });
  return bucket.count <= 60;
}

export function cronAuthorized(authorization?: string) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || !authorization) return false;
  const actual = Buffer.from(authorization);
  const expected = Buffer.from(`Bearer ${secret}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function cleanup(db: PrismaClient) {
  const where = { expiresAt: { lte: new Date() } };
  await db.$transaction([
    db.session.deleteMany({ where }),
    db.verification.deleteMany({ where }),
    db.accountLimit.deleteMany({ where }),
  ]);
}
