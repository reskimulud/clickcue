import type { BetterAuthPlugin, DBAdapter } from 'better-auth';
import { createAuthEndpoint, createAuthMiddleware } from 'better-auth/api';
import { sha256Hex } from '../../web/src/lib/mcue';
import { answerDraft, waitingDrafts } from './drafts';
import { belongsTo, date, fields, number, owned, owner, read, text, write } from './endpoints';
import { problem, rowId, type Project } from './revisions';
import { waitingSpeech, type Speech } from './speech';

export const READ_SCOPE = 'songs:read';
export const DRAFT_SCOPE = 'drafts:write';
export const ACCESS_HOURS = 8;
const CALLS_PER_MINUTE = 60;
const MINUTE = 60_000;

/** What one musician allows one assistant. A token without this row opens nothing. */
export type Assistant = {
  id: string;
  userId: string;
  sessionId: string;
  clientId: string;
  name: string;
  /** The ids of the chosen songs, as JSON. */
  songs: string;
  drafts: boolean;
  speech: boolean;
  /** Speech that this connection has generated or tried to generate. */
  characters: number;
  expiresAt: Date;
  calls: number;
  countedFrom: Date;
};

const assistantId = (user: string, client: string) => sha256Hex(JSON.stringify([user, client]));
const boolean = { type: 'boolean', required: true } as const;

/** Reads the songs an assistant may see, never those of another account. */
export const allowedSongs = (adapter: DBAdapter, { userId, songs }: Assistant) =>
  adapter.findMany<Project>({
    model: 'project',
    where: [
      { field: 'userId', value: userId },
      { field: 'id', operator: 'in', value: JSON.parse(songs) as string[] },
      { field: 'head', operator: 'ne', value: '' },
    ],
    sortBy: { field: 'updatedAt', direction: 'desc' },
  });

/**
 * Looks up the permission for one call and counts the call. This runs every
 * time, because the library cannot revoke a token that it already issued.
 */
export async function admitAssistant(adapter: DBAdapter, user: string, client: string) {
  const now = new Date();
  const where = [
    { field: 'id', value: await assistantId(user, client) },
    { field: 'expiresAt', operator: 'gt' as const, value: now },
  ];
  const recently = { field: 'countedFrom', value: new Date(now.getTime() - MINUTE) };
  const assistant =
    (await adapter.incrementOne<Assistant>({
      model: 'assistant',
      where: [
        ...where,
        { ...recently, operator: 'gt' },
        { field: 'calls', operator: 'lt', value: CALLS_PER_MINUTE },
      ],
      increment: { calls: 1 },
    })) ??
    (await adapter.update<Assistant>({
      model: 'assistant',
      where: [...where, { ...recently, operator: 'lte' }],
      update: { calls: 1, countedFrom: now },
    }));
  if (assistant) return assistant;
  return (await adapter.findOne({ model: 'assistant', where })) ? 'busy' : undefined;
}

/** Stores which assistants can read which songs, and the drafts and speech they send. */
export function assistants() {
  return {
    id: 'assistants',
    schema: {
      assistant: {
        fields: {
          userId: belongsTo('user'),
          // Signing out, also from another device, ends the access as well.
          sessionId: belongsTo('session'),
          clientId: text,
          name: text,
          songs: text,
          drafts: boolean,
          speech: boolean,
          characters: number,
          expiresAt: date,
          calls: number,
          countedFrom: date,
        },
      },
      draft: {
        fields: {
          projectId: belongsTo('project'),
          digest: text,
          version: text,
          clientId: text,
          assistant: text,
          changes: text,
          createdAt: date,
          expiresAt: date,
        },
      },
      answer: { fields: { projectId: belongsTo('project'), expiresAt: date } },
      speech: {
        fields: {
          projectId: belongsTo('project'),
          key: text,
          milliseconds: number,
          base64: text,
          expiresAt: date,
        },
      },
    },
    hooks: {
      before: [
        {
          // Songs are chosen for every connection, so never skip that screen. The
          // library runs the same endpoint again after the choice. Leave that alone.
          matcher: ({ request }) =>
            !!request && new URL(request.url).pathname.endsWith('/oauth2/authorize'),
          handler: createAuthMiddleware((ctx) =>
            Promise.resolve({ context: { query: { ...ctx.query, prompt: 'consent' } } }),
          ),
        },
      ],
    },
    endpoints: {
      connectAssistant: createAuthEndpoint('/assistants', write, async (ctx) => {
        const userId = owner(ctx);
        const { client: clientId, songs, drafts, speech } = fields(ctx);
        const { adapter, session } = ctx.context;
        const client =
          typeof clientId === 'string' &&
          (await adapter.findOne<{ name?: string }>({
            model: 'oauthClient',
            where: [{ field: 'clientId', value: clientId }],
          }));
        if (typeof clientId !== 'string' || !client || !Array.isArray(songs) || !songs.length)
          throw problem('UNPROCESSABLE_ENTITY', 'INVALID_ASSISTANT');
        const now = new Date();
        const ends = Math.min(
          now.getTime() + ACCESS_HOURS * 60 * MINUTE,
          session.session.expiresAt.getTime(),
        );
        const row = {
          id: await assistantId(userId, clientId),
          userId,
          sessionId: session.session.id,
          clientId,
          name: client.name ?? '',
          songs: JSON.stringify(songs.map(String)),
          drafts: drafts === true,
          // Speech without a draft would cost money and change nothing.
          speech: drafts === true && speech === true,
          characters: 0,
          expiresAt: new Date(ends),
          calls: 0,
          countedFrom: now,
        };
        if ((await allowedSongs(adapter, row)).length !== songs.length)
          throw problem('NOT_FOUND', 'PROJECT_NOT_FOUND');
        // The new choice replaces the earlier one.
        await adapter.transaction(async (tx) => {
          await tx.delete({ model: 'assistant', where: [{ field: 'id', value: row.id }] });
          await tx.deleteMany({
            model: 'assistant',
            where: [{ field: 'expiresAt', operator: 'lte', value: now }],
          });
          await tx.create({ model: 'assistant', data: row, forceAllowId: true });
        });
        return ctx.json({ id: row.id });
      }),
      listAssistants: createAuthEndpoint('/assistants', read, async (ctx) => {
        const own = { field: 'userId', value: owner(ctx) };
        const { adapter } = ctx.context;
        const rows = await adapter.findMany<Assistant>({
          model: 'assistant',
          where: [own, { field: 'expiresAt', operator: 'gt', value: new Date() }],
        });
        return ctx.json(
          await Promise.all(
            rows.map(async (row) => {
              const { id, clientId, name, drafts, speech, characters, expiresAt } = row;
              const songs = (await allowedSongs(adapter, row)).map(({ title }) => title);
              const allows = { songs, drafts, speech, characters, expiresAt };
              return { id, client: clientId, name, ...allows };
            }),
          ),
        );
      }),
      disconnectAssistant: createAuthEndpoint('/assistants/:id/delete', write, async (ctx) => {
        const where = [
          { field: 'id', value: ctx.params.id },
          { field: 'userId', value: owner(ctx) },
        ];
        await ctx.context.adapter.deleteMany({ model: 'assistant', where });
        return ctx.json({ success: true });
      }),
      listDrafts: createAuthEndpoint('/projects/:id/drafts', read, async (ctx) => {
        const { id: project } = await owned(ctx, ctx.params.id);
        const drafts = await waitingDrafts(ctx.context.adapter, project);
        return ctx.json(
          drafts.map(({ digest, version, clientId, assistant, changes, createdAt }) => ({
            id: digest,
            version,
            client: clientId,
            name: assistant,
            createdAt,
            changes: JSON.parse(changes) as unknown,
          })),
        );
      }),
      listSpeech: createAuthEndpoint('/projects/:id/speech', read, async (ctx) => {
        const { id: project } = await owned(ctx, ctx.params.id);
        const speech = await waitingSpeech(ctx.context.adapter, project);
        return ctx.json(speech.map(({ key }) => key));
      }),
      readSpeech: createAuthEndpoint('/projects/:id/speech/:key', read, async (ctx) => {
        const { id: project } = await owned(ctx, ctx.params.id);
        const speech = await ctx.context.adapter.findOne<Speech>({
          model: 'speech',
          where: [{ field: 'id', value: rowId(project, ctx.params.key) }],
        });
        if (!speech) throw problem('NOT_FOUND', 'SPEECH_NOT_FOUND');
        return ctx.json({ base64: speech.base64 });
      }),
      answerDraft: createAuthEndpoint('/projects/:id/drafts/:draft/answer', write, async (ctx) => {
        const { id } = await owned(ctx, ctx.params.id);
        await answerDraft(ctx.context.adapter, id, ctx.params.draft);
        return ctx.json({ success: true });
      }),
    },
  } satisfies BetterAuthPlugin;
}
