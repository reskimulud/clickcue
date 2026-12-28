import type { DBAdapter } from 'better-auth';
import { generateRandomString } from 'better-auth/crypto';
import { sha256Hex } from '../../web/src/lib/mcue';
import { activeShares, problem, rowId, type Revision, type Share } from './revisions';
import { SHARE_DAYS } from './sharing';
import type { CloudSong } from './songPayload';

const MAX_SHARES = 20;

/**
 * Creates a link to one version. Only a fingerprint of its code is stored, so a
 * copy of the database opens nothing and nobody can read the link again.
 */
export async function createShare(
  adapter: DBAdapter,
  projectId: string,
  { revision, days }: Record<string, unknown>,
) {
  if (typeof revision !== 'string' || !SHARE_DAYS.some((choice) => choice === days))
    throw problem('UNPROCESSABLE_ENTITY', 'INVALID_SHARE');
  const revisionId = rowId(projectId, revision);
  const where = [{ field: 'id', value: revisionId }];
  if (!(await adapter.findOne({ model: 'revision', where, select: ['id'] })))
    throw problem('NOT_FOUND', 'REVISION_NOT_FOUND');
  if ((await activeShares(adapter, projectId)).length >= MAX_SHARES)
    throw problem('FORBIDDEN', 'TOO_MANY_LINKS');

  const code = generateRandomString(32);
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + (days as number) * 24 * 60 * 60_000);
  const id = await sha256Hex(code);
  await adapter.create({
    model: 'share',
    data: { id, projectId, revisionId, createdAt, expiresAt },
    forceAllowId: true,
  });
  return { code, id, createdAt, expiresAt };
}

/** What anyone with the link can read. Unknown, expired and revoked look the same. */
export async function openShare(adapter: DBAdapter, code: string) {
  const share = await adapter.findOne<Share>({
    model: 'share',
    where: [{ field: 'id', value: await sha256Hex(code) }],
  });
  const revision =
    share &&
    share.expiresAt > new Date() &&
    (await adapter.findOne<Revision>({
      model: 'revision',
      where: [{ field: 'id', value: share.revisionId }],
    }));
  if (!revision) throw problem('NOT_FOUND', 'SHARE_NOT_FOUND');
  return {
    projectId: share.projectId,
    // Nothing here names the owner, the project or its other versions.
    shared: {
      schema: revision.schema,
      expiresAt: share.expiresAt,
      content: JSON.parse(revision.content) as CloudSong,
    },
  };
}
