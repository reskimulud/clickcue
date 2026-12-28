import type { DBAdapter } from 'better-auth';
import { APIError } from 'better-auth/api';
import { MAX_CLIP_BYTES, SONG_SCHEMA, toCloudSong, type CloudSong } from './songPayload';

export type Project = {
  id: string;
  userId: string;
  localId: string;
  title: string;
  /** The current revision. Empty until the first one arrives. */
  head: string;
  schema: number;
  version: number;
  updatedAt: Date;
};

export type Revision = {
  id: string;
  projectId: string;
  schema: number;
  content: string;
  createdAt: Date;
  /** Set for a version that lost against a newer one and never became current. */
  conflict: boolean;
  keptUntil: Date | null;
};

export type Clip = {
  id: string;
  projectId: string;
  size: number;
  milliseconds: number;
  base64: string;
};

/** A link to one version. `id` is the fingerprint of the code in the link. */
export type Share = {
  id: string;
  projectId: string;
  revisionId: string;
  createdAt: Date;
  expiresAt: Date;
};

const KEPT_REVISIONS = 50;
const CONFLICT_DAYS = 30;
const MAX_SONG_BYTES = 1024 * 1024;
const MAX_SONG_CLIP_BYTES = 20 * MAX_CLIP_BYTES;

/** Prefixing rows with their project keeps ids sent by a client from colliding. */
export const rowId = (project: string, id: string) => `${project}:${id}`;
const plainId = (row: string) => row.slice(row.indexOf(':') + 1);

export function problem(
  status:
    | 'CONFLICT'
    | 'FORBIDDEN'
    | 'NOT_FOUND'
    | 'PAYLOAD_TOO_LARGE'
    | 'SERVICE_UNAVAILABLE'
    | 'UNPROCESSABLE_ENTITY',
  code: string,
  details: Record<string, unknown> = {},
) {
  return new APIError(status, { code, message: code, ...details });
}

export const missingProject = () => problem('NOT_FOUND', 'PROJECT_NOT_FOUND');

/** The current version of a song. */
export async function readVersion(adapter: DBAdapter, { id, head }: Project) {
  const revision = await adapter.findOne<Revision>({
    model: 'revision',
    where: [{ field: 'id', value: rowId(id, head) }],
  });
  if (!revision) throw problem('NOT_FOUND', 'SONG_NOT_FOUND');
  return JSON.parse(revision.content) as CloudSong;
}

/**
 * Makes a version current only when it was edited from the current one. Any
 * other version is stored next to it, so neither side is lost.
 */
export async function saveRevision(
  adapter: DBAdapter,
  project: Project,
  body: Record<string, unknown>,
) {
  const { id, parent, schema, song, clips, resolved } = body;
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id) || typeof parent !== 'string')
    throw problem('UNPROCESSABLE_ENTITY', 'INVALID_SONG');
  if (typeof schema !== 'number' || schema > SONG_SCHEMA || schema < project.schema)
    throw problem('CONFLICT', 'OUTDATED');

  const content = await checkSong(adapter, project, song, clips);
  const createdAt = new Date();
  const keptUntil = new Date(createdAt.getTime() + CONFLICT_DAYS * 24 * 60 * 60_000);
  const revision = {
    id: rowId(project.id, id),
    projectId: project.id,
    schema,
    content: JSON.stringify(content),
    createdAt,
  };
  const own = [{ field: 'id', value: project.id }];

  const saved = await adapter.transaction(async (tx) => {
    const moved = await tx.incrementOne<Project>({
      model: 'project',
      where: [...own, { field: 'head', value: parent }],
      increment: { version: 1 },
      set: { head: id, schema, title: content.song.title, updatedAt: createdAt },
    });
    if (!moved) return false;
    await tx.create({
      model: 'revision',
      data: { ...revision, conflict: false, keptUntil: null },
      forceAllowId: true,
    });
    if (resolved === true)
      await tx.update({
        model: 'revision',
        where: [{ field: 'id', value: rowId(project.id, parent) }],
        update: { keptUntil },
      });
    return true;
  });
  if (saved) {
    await prune(adapter, project.id, id);
    return { head: id };
  }

  const current = await adapter.findOne<Project>({ model: 'project', where: own });
  if (!current) throw missingProject();
  const known = await adapter.findOne<Revision>({
    model: 'revision',
    where: [{ field: 'id', value: revision.id }],
  });
  // The first attempt arrived and only its response was lost.
  if (known && !known.conflict) return { head: current.head };
  if (!known)
    await adapter.create({
      model: 'revision',
      data: { ...revision, conflict: true, keptUntil },
      forceAllowId: true,
    });
  throw problem('CONFLICT', 'VERSION_CONFLICT', { head: current.head });
}

async function checkSong(adapter: DBAdapter, project: Project, song: unknown, clips: unknown) {
  if (!song || typeof song !== 'object' || !clips || typeof clips !== 'object')
    throw problem('UNPROCESSABLE_ENTITY', 'INVALID_SONG');
  const content = toCloudSong(song, clips as Record<string, unknown>);
  if (!content.song.sections.length) throw problem('UNPROCESSABLE_ENTITY', 'INVALID_SONG');
  if (JSON.stringify(content).length > MAX_SONG_BYTES)
    throw problem('PAYLOAD_TOO_LARGE', 'SONG_TOO_LARGE');

  const hashes = [...new Set(Object.values(content.clips))];
  if (!hashes.length) return content;
  const stored = await adapter.findMany<Pick<Clip, 'id' | 'size'>>({
    model: 'clip',
    where: [{ field: 'id', operator: 'in', value: hashes.map((hash) => rowId(project.id, hash)) }],
    select: ['id', 'size'],
    limit: hashes.length,
  });
  const found = new Set(stored.map(({ id }) => plainId(id)));
  const missing = hashes.filter((hash) => !found.has(hash));
  if (missing.length) throw problem('UNPROCESSABLE_ENTITY', 'MISSING_CLIPS', { missing });
  if (stored.reduce((total, { size }) => total + size, 0) > MAX_SONG_CLIP_BYTES)
    throw problem('PAYLOAD_TOO_LARGE', 'SONG_TOO_LARGE');
  return content;
}

export async function listRevisions(adapter: DBAdapter, projectId: string) {
  const rows = await adapter.findMany<Omit<Revision, 'content'>>({
    model: 'revision',
    where: [{ field: 'projectId', value: projectId }],
    sortBy: { field: 'createdAt', direction: 'desc' },
    select: ['id', 'createdAt', 'conflict'],
    limit: 500,
  });
  return rows.map(({ id, createdAt, conflict }) => ({ id: plainId(id), createdAt, conflict }));
}

/** The links that still work. Expired ones are deleted on the way. */
export async function activeShares(adapter: DBAdapter, projectId: string) {
  const own = { field: 'projectId', value: projectId };
  await adapter.deleteMany({
    model: 'share',
    where: [own, { field: 'expiresAt', operator: 'lte', value: new Date() }],
  });
  return adapter.findMany<Share>({
    model: 'share',
    where: [own],
    sortBy: { field: 'createdAt', direction: 'desc' },
  });
}

/** Drops old versions, then the cue recordings that no remaining version uses. */
async function prune(adapter: DBAdapter, projectId: string, head: string) {
  const where = [{ field: 'projectId', value: projectId }];
  const older = await adapter.findMany<Pick<Revision, 'id' | 'keptUntil'>>({
    model: 'revision',
    where,
    sortBy: { field: 'createdAt', direction: 'desc' },
    offset: KEPT_REVISIONS,
    // The library can only sort by a selected column here.
    select: ['id', 'keptUntil', 'createdAt'],
    limit: 500,
  });
  if (!older.length) return;
  const shares = await activeShares(adapter, projectId);
  const kept = new Set([rowId(projectId, head), ...shares.map(({ revisionId }) => revisionId)]);
  const expired = older.filter(
    ({ id, keptUntil }) => !kept.has(id) && !(keptUntil && keptUntil > new Date()),
  );
  if (!expired.length) return;
  await remove(adapter, 'revision', expired);

  const remaining = await adapter.findMany<Pick<Revision, 'content'>>({
    model: 'revision',
    where,
    select: ['content'],
    limit: 1000,
  });
  const used = new Set(
    remaining.flatMap(({ content }) =>
      Object.values((JSON.parse(content) as { clips: Record<string, string> }).clips),
    ),
  );
  const clips = await adapter.findMany<Pick<Clip, 'id'>>({
    model: 'clip',
    where,
    select: ['id'],
    limit: 10_000,
  });
  await remove(
    adapter,
    'clip',
    clips.filter(({ id }) => !used.has(plainId(id))),
  );
}

async function remove(adapter: DBAdapter, model: string, rows: { id: string }[]) {
  if (!rows.length) return;
  await adapter.deleteMany({
    model,
    where: [{ field: 'id', operator: 'in', value: rows.map(({ id }) => id) }],
  });
}
