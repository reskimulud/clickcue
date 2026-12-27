import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthEndpoint, sessionMiddleware } from 'better-auth/api';

type Ownership = { id: string; userId: string; localId: string };

/**
 * Records who owns a cloud project. The owner always comes from the session and
 * the id from the server. A .mcue file keeps its project id when it is shared,
 * so `localId` identifies nothing on its own.
 */
export function projectOwnership() {
  return {
    id: 'project-ownership',
    schema: {
      project: {
        fields: {
          userId: {
            type: 'string',
            required: true,
            references: { model: 'user', field: 'id', onDelete: 'cascade' },
          },
          localId: { type: 'string', required: true },
        },
      },
    },
    endpoints: {
      createProject: createAuthEndpoint(
        '/projects',
        { method: 'POST', use: [sessionMiddleware] },
        async (ctx) => {
          const { localId } = (ctx.body ?? {}) as { localId?: unknown };
          if (typeof localId !== 'string' || !localId || localId.length > 128)
            throw new APIError('BAD_REQUEST', { message: 'Invalid project id.' });
          const { id } = await ctx.context.adapter.create<Omit<Ownership, 'id'>, Ownership>({
            model: 'project',
            data: { userId: ctx.context.session.user.id, localId },
          });
          return ctx.json({ id });
        },
      ),
      listProjects: createAuthEndpoint(
        '/projects',
        { method: 'GET', use: [sessionMiddleware] },
        async (ctx) => {
          const owned = await ctx.context.adapter.findMany<Ownership>({
            model: 'project',
            where: [{ field: 'userId', value: ctx.context.session.user.id }],
          });
          return ctx.json(owned.map(({ id, localId }) => ({ id, localId })));
        },
      ),
      readProject: createAuthEndpoint(
        '/projects/:id',
        { method: 'GET', use: [sessionMiddleware] },
        async (ctx) => {
          const project = await ctx.context.adapter.findOne<Ownership>({
            model: 'project',
            where: [
              { field: 'id', value: ctx.params.id },
              { field: 'userId', value: ctx.context.session.user.id },
            ],
          });
          // Someone else's project looks the same as one that does not exist.
          if (!project) throw new APIError('NOT_FOUND', { message: 'Project not found.' });
          return ctx.json({ id: project.id, localId: project.localId });
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}
