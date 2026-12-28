import type { DBAdapter } from 'better-auth';
import { sessionMiddleware } from 'better-auth/api';
import { missingProject, problem, type Project } from './revisions';

export type Context = {
  headers?: Headers;
  body?: unknown;
  context: {
    session: { user: { id: string }; session: { id: string; expiresAt: Date } };
    adapter: DBAdapter;
  };
};

/**
 * Another tab can switch accounts between two requests. Every request names the
 * account it is meant for, so a song never lands in someone else's.
 */
export function owner(ctx: Context) {
  const { id } = ctx.context.session.user;
  if (ctx.headers?.get('x-clickcue-account') !== id) throw problem('CONFLICT', 'ACCOUNT_CHANGED');
  return id;
}

export async function owned(ctx: Context, id: string) {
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

export const fields = (ctx: Context) => (ctx.body ?? {}) as Record<string, unknown>;
export const read = { method: 'GET' as const, use: [sessionMiddleware] };
export const write = { method: 'POST' as const, use: [sessionMiddleware] };
export const belongsTo = (model: string) =>
  ({
    type: 'string',
    required: true,
    index: true,
    references: { model, field: 'id', onDelete: 'cascade' },
  }) as const;
export const text = { type: 'string', required: true } as const;
export const number = { type: 'number', required: true } as const;
export const date = { type: 'date', required: true } as const;
