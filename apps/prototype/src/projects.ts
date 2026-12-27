import type { BetterAuthPlugin, DBAdapter } from 'better-auth';
import { createAuthEndpoint, sessionMiddleware } from 'better-auth/api';
import { sha256Hex } from '../../web/src/lib/mcue';
import {
  activeShares,
  listRevisions,
  missingProject,
  problem,
  rowId,
  saveRevision,
  type Clip,
  type Project,
  type Revision,
} from './revisions';
import { createShare, openShare } from './shares';
import { clipHash, MAX_CLIP_BYTES } from './songPayload';

const MAX_PROJECTS = 50;

type Context = {
  headers?: Headers;
  body?: unknown;
  context: { session: { user: { id: string } }; adapter: DBAdapter };
};

/**
 * Another tab can switch accounts between two requests. Every request names the
 * account it is meant for, so a song never lands in someone else's.
 */
function owner(ctx: Context) {
  const { id } = ctx.context.session.user;
  if (ctx.headers?.get('x-clickcue-account') !== id) throw problem('CONFLICT', 'ACCOUNT_CHANGED');
  return id;
}

async function owned(ctx: Context, id: string) {
  const project = await ctx.context.adapter.findOne<Project>({
    model: 'project',
    where: [
      { field: 'id', value: id },
      { field: 'userId', value: owner(ctx) },
    ],
  });
  // Someone else's project looks the same as one that does not exist.
  if (!project) throw missingProject();
  return project;
}

async function readClip(adapter: DBAdapter, project: string, hash: string) {
  const clip = await adapter.findOne<Clip>({
    model: 'clip',
    where: [{ field: 'id', value: rowId(project, hash) }],
  });
  if (!clip) throw problem('NOT_FOUND', 'CLIP_NOT_FOUND');
  return { base64: clip.base64 };
}

/** A link opens without an account. Its code travels in a header, never in a URL. */
function shared(ctx: Omit<Context, 'context'> & { context: { adapter: DBAdapter } }) {
  return openShare(ctx.context.adapter, ctx.headers?.get('x-clickcue-share') ?? '');
}

const fields = (ctx: Context) => (ctx.body ?? {}) as Record<string, unknown>;
const read = { method: 'GET' as const, use: [sessionMiddleware] };
const write = { method: 'POST' as const, use: [sessionMiddleware] };
const belongsTo = (model: string) =>
  ({
    type: 'string',
    required: true,
    index: true,
    references: { model, field: 'id', onDelete: 'cascade' },
  }) as const;
const text = { type: 'string', required: true } as const;
const number = { type: 'number', required: true } as const;
const date = { type: 'date', required: true } as const;

/** Stores the versions of songs whose owner turned on sync. */
export function cloudProjects() {
  return {
    id: 'cloud-projects',
    schema: {
      project: {
        fields: {
          userId: belongsTo('user'),
          localId: text,
          title: text,
          head: text,
          schema: number,
          version: number,
          updatedAt: date,
        },
      },
      revision: {
        fields: {
          projectId: belongsTo('project'),
          schema: number,
          content: text,
          createdAt: date,
          conflict: { type: 'boolean', required: true },
          keptUntil: { type: 'date', required: false },
        },
      },
      clip: { fields: { projectId: belongsTo('project'), size: number, base64: text } },
      share: {
        fields: {
          projectId: belongsTo('project'),
          revisionId: belongsTo('revision'),
          createdAt: date,
          expiresAt: date,
        },
      },
    },
    endpoints: {
      createProject: createAuthEndpoint('/projects', write, async (ctx) => {
        const userId = owner(ctx);
        const { localId } = fields(ctx);
        if (typeof localId !== 'string' || !localId || localId.length > 128)
          throw problem('UNPROCESSABLE_ENTITY', 'INVALID_SONG');
        // One account has one cloud copy of a song, however often this repeats.
        const id = await sha256Hex(`${userId}:${localId}`);
        const { adapter } = ctx.context;
        const find = () =>
          adapter.findOne<Project>({ model: 'project', where: [{ field: 'id', value: id }] });
        if (await find()) return ctx.json({ id });
        const songs = [{ field: 'userId', value: userId }];
        if ((await adapter.count({ model: 'project', where: songs })) >= MAX_PROJECTS)
          throw problem('FORBIDDEN', 'TOO_MANY_SONGS');
        const empty = { title: '', head: '', schema: 0, version: 0, updatedAt: new Date() };
        await adapter
          .create({
            model: 'project',
            data: { id, userId, localId, ...empty },
            forceAllowId: true,
          })
          .catch(async (error: unknown) => {
            if (!(await find())) throw error;
          });
        return ctx.json({ id });
      }),
      listProjects: createAuthEndpoint('/projects', read, async (ctx) => {
        const projects = await ctx.context.adapter.findMany<Project>({
          model: 'project',
          where: [
            { field: 'userId', value: owner(ctx) },
            { field: 'head', operator: 'ne', value: '' },
          ],
          sortBy: { field: 'updatedAt', direction: 'desc' },
        });
        return ctx.json(
          projects.map(({ id, localId, title, updatedAt }) => ({ id, localId, title, updatedAt })),
        );
      }),
      readProject: createAuthEndpoint('/projects/:id', read, async (ctx) => {
        const { id, head, schema } = await owned(ctx, ctx.params.id);
        const revisions = await listRevisions(ctx.context.adapter, id);
        return ctx.json({ id, head, schema, revisions });
      }),
      deleteProject: createAuthEndpoint('/projects/:id/delete', write, async (ctx) => {
        const { id } = await owned(ctx, ctx.params.id);
        await ctx.context.adapter.delete({ model: 'project', where: [{ field: 'id', value: id }] });
        return ctx.json({ success: true });
      }),
      saveRevision: createAuthEndpoint('/projects/:id/revisions', write, async (ctx) => {
        const project = await owned(ctx, ctx.params.id);
        return ctx.json(await saveRevision(ctx.context.adapter, project, fields(ctx)));
      }),
      readRevision: createAuthEndpoint('/projects/:id/revisions/:revision', read, async (ctx) => {
        const { id } = await owned(ctx, ctx.params.id);
        const revision = await ctx.context.adapter.findOne<Revision>({
          model: 'revision',
          where: [{ field: 'id', value: rowId(id, ctx.params.revision) }],
        });
        if (!revision) throw problem('NOT_FOUND', 'REVISION_NOT_FOUND');
        const { schema, createdAt, content } = revision;
        return ctx.json({ schema, createdAt, content: JSON.parse(content) as unknown });
      }),
      saveClip: createAuthEndpoint('/projects/:id/clips', write, async (ctx) => {
        const { id } = await owned(ctx, ctx.params.id);
        const { base64 } = fields(ctx);
        const hash = typeof base64 === 'string' ? await clipHash(base64) : undefined;
        if (typeof base64 !== 'string' || !hash)
          throw problem('UNPROCESSABLE_ENTITY', 'INVALID_CLIP', { limit: MAX_CLIP_BYTES });
        const { adapter } = ctx.context;
        const row = {
          id: rowId(id, hash),
          projectId: id,
          size: Math.ceil((base64.length * 3) / 4),
          base64,
        };
        const where = [{ field: 'id', value: row.id }];
        if (!(await adapter.findOne<Clip>({ model: 'clip', where, select: ['id'] })))
          await adapter.create({ model: 'clip', data: row, forceAllowId: true });
        return ctx.json({ hash });
      }),
      readClip: createAuthEndpoint('/projects/:id/clips/:hash', read, async (ctx) => {
        const { id } = await owned(ctx, ctx.params.id);
        return ctx.json(await readClip(ctx.context.adapter, id, ctx.params.hash));
      }),
      createShare: createAuthEndpoint('/projects/:id/shares', write, async (ctx) => {
        const { id } = await owned(ctx, ctx.params.id);
        return ctx.json(await createShare(ctx.context.adapter, id, fields(ctx)));
      }),
      listShares: createAuthEndpoint('/projects/:id/shares', read, async (ctx) => {
        const { id: project } = await owned(ctx, ctx.params.id);
        const shares = await activeShares(ctx.context.adapter, project);
        return ctx.json(
          shares.map(({ id, createdAt, expiresAt }) => ({ id, createdAt, expiresAt })),
        );
      }),
      deleteShare: createAuthEndpoint('/projects/:id/shares/:share/delete', write, async (ctx) => {
        const { id } = await owned(ctx, ctx.params.id);
        const where = [
          { field: 'id', value: ctx.params.share },
          { field: 'projectId', value: id },
        ];
        await ctx.context.adapter.deleteMany({ model: 'share', where });
        return ctx.json({ success: true });
      }),
      readShared: createAuthEndpoint('/shared', { method: 'GET' }, async (ctx) => {
        ctx.setHeader('Cache-Control', 'no-store');
        return ctx.json((await shared(ctx)).shared);
      }),
      readSharedClip: createAuthEndpoint('/shared/clips/:hash', { method: 'GET' }, async (ctx) => {
        ctx.setHeader('Cache-Control', 'no-store');
        const { projectId, shared: song } = await shared(ctx);
        // Other versions of the song can hold recordings that were not shared.
        if (!Object.values(song.content.clips).includes(ctx.params.hash))
          throw problem('NOT_FOUND', 'CLIP_NOT_FOUND');
        return ctx.json(await readClip(ctx.context.adapter, projectId, ctx.params.hash));
      }),
    },
  } satisfies BetterAuthPlugin;
}
