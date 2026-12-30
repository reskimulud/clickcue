import { createHash } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AccountDatabase } from '../accounts/account-database.js';
import { hashPattern, MAX_SONG_BYTES, SONG_SCHEMA, toCloudSong } from '../contracts/song.js';
import { applyDraft } from '../contracts/draft.js';
import { changesSchema, type Proposal } from './draft.dto.js';
import type { Access } from './mcp.model.js';
import { describeSong } from '../contracts/song-view.js';

import { proposalSpeech, speechLifetime as lifetime } from './speech.model.js';

export class ToolError extends Error {
  constructor(
    readonly code: 'SONG_NOT_FOUND' | 'SONG_CHANGED' | 'READ_ONLY' | 'SONG_TOO_LARGE' | 'OUTDATED',
  ) {
    super(code);
  }
}

// The grant id changes on reconnect. A request already in flight must not
// silently inherit a replacement grant, even for the same account and app.
function selected(access: Access, write = false): Prisma.ProjectWhereInput {
  const expiresAt = { gt: new Date() };
  return {
    userId: access.userId,
    head: { not: '' },
    assistantSongs: {
      some: {
        assistant: {
          id: access.id,
          clientId: access.clientId,
          userId: access.userId,
          expiresAt,
          session: { userId: access.userId, expiresAt },
          client: { OR: [{ disabled: false }, { disabled: null }] },
          ...(write && { drafts: true }),
        },
      },
    },
  };
}

export async function lockProject(tx: Prisma.TransactionClient, userId: string, id: string) {
  // The same project row serializes head updates, proposals and owner answers.
  // Draft writes never change the account's song/clip budget.
  const [project] = await tx.$queryRaw<{ head: string }[]>`
    SELECT head FROM project WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
  return project;
}

async function answered(tx: Prisma.TransactionClient, projectId: string, digest: string) {
  const marker = await tx.draftAnswer.findUnique({
    where: { projectId_digest: { projectId, digest } },
    select: { expiresAt: true },
  });
  return !!marker && marker.expiresAt.getTime() > Date.now();
}

@Injectable()
export class DraftService {
  constructor(@Inject(AccountDatabase) private readonly store: AccountDatabase) {}
  private get db() {
    return this.store.required.client;
  }

  async list(access: Access) {
    const rows = await this.db.project.findMany({
      where: { ...selected(access), id: { in: access.projects } },
      select: { id: true, title: true, head: true },
      orderBy: { id: 'asc' },
    });
    return { songs: rows.map(({ id, title, head }) => ({ id, title, version: head })) };
  }

  private async project(access: Access, id: string) {
    if (!access.projects.includes(id)) throw new ToolError('SONG_NOT_FOUND');
    const row = await this.db.project.findFirst({
      where: { id, ...selected(access) },
      select: { head: true, title: true },
    });
    if (!row) throw new ToolError('SONG_NOT_FOUND');
    return row;
  }

  private async arrangement(projectId: string, id: string) {
    const row = await this.db.revision.findUnique({
      where: { projectId_id: { projectId, id } },
      select: { schema: true, content: true },
    });
    if (!row) throw new ToolError('SONG_CHANGED');
    if (row.schema !== SONG_SCHEMA) throw new ToolError('OUTDATED');
    const content = row.content as Prisma.JsonObject;
    const { song, clips } = toCloudSong(content.song, content.clips);
    const entries = Object.entries(clips);
    const times = entries.length
      ? await this.db.clip.findMany({
          where: { projectId, hash: { in: [...new Set(Object.values(clips))] } },
          select: { hash: true, milliseconds: true },
        })
      : [];
    const byHash = new Map(times.map((row) => [row.hash, row.milliseconds]));
    const lengths = new Map(entries.map(([key, hash]) => [key, byHash.get(hash) ?? 0]));
    return { song, clips, lengths };
  }

  async speechSource(access: Access, id: string) {
    const { head } = await this.project(access, id);
    return { head, ...(await this.arrangement(id, head)) };
  }

  async read(access: Access, id: string) {
    const { head: version, title } = await this.project(access, id);
    const { song, lengths } = await this.arrangement(id, version);
    const own = await this.db.assistantDraft.findFirst({
      where: { projectId: id, clientId: access.clientId, expiresAt: { gt: new Date() } },
      select: { version: true, changes: true },
    });
    return {
      id,
      title,
      version,
      ...describeSong(song, lengths),
      draft: own ? { version: own.version, changes: changesSchema.parse(own.changes) } : undefined,
    };
  }

  async propose(access: Access, input: Proposal) {
    if (!access.drafts) throw new ToolError('READ_ONLY');
    const { song: projectId, version, changes } = input;
    const { clientId, userId, name } = access;
    const { head } = await this.project(access, projectId);
    const digest = createHash('sha256')
      .update(JSON.stringify([projectId, clientId, version, changes]))
      .digest('hex');
    const late = { draft: digest, status: 'answered' };
    if (await answered(this.db, projectId, digest)) return late;
    if (head !== version) throw new ToolError('SONG_CHANGED');

    // Do the expensive work before locking. No proposed edits reach a revision.
    const { song, clips, lengths } = await this.arrangement(projectId, version);
    const next = applyDraft(song, changes);
    const candidates = proposalSpeech(song, next);
    const speechKeys: string[] = [];
    if (candidates.size) {
      const speech = await this.db.draftSpeech.findMany({
        where: {
          projectId,
          key: { in: [...new Set(candidates.values())] },
          claim: null,
          expiresAt: { gt: new Date() },
        },
        select: { key: true, milliseconds: true },
        orderBy: { key: 'asc' },
      });
      const hits = new Set(speech.map((row) => row.key));
      for (const { key, milliseconds } of speech) {
        lengths.set(key, milliseconds);
        speechKeys.push(key);
      }
      for (const cue of next.cues) {
        const key = candidates.get(cue.id);
        if (key && hits.has(key)) Object.assign(cue, { audioKey: key });
      }
    }
    if (Buffer.byteLength(JSON.stringify({ song: next, clips })) > MAX_SONG_BYTES)
      throw new ToolError('SONG_TOO_LARGE');
    const before = new Set(song.cues.map((cue) => JSON.stringify(cue)));
    const cues = describeSong(next, lengths).cues.filter(
      (cue, i) => !before.has(JSON.stringify(next.cues[i])) || cue.overlaps || cue.ends === null,
    );

    const waiting = await this.db.$transaction(async (tx) => {
      const current = await lockProject(tx, userId, projectId);
      if (
        !current ||
        !(await tx.project.findFirst({
          where: { id: projectId, ...selected(access, true) },
          select: { id: true },
        }))
      )
        throw new ToolError('SONG_NOT_FOUND');
      // Check again *after* acquiring the row lock. An answer for A wins
      // even if B replaced A or the musician saved a newer song in between.
      if (await answered(tx, projectId, digest)) return false;
      if (current.head !== version) throw new ToolError('SONG_CHANGED');
      const createdAt = new Date();
      const where = { projectId_clientId: { projectId, clientId } };
      const existing = await tx.assistantDraft.findUnique({
        where,
        select: { digest: true, expiresAt: true, speechKeys: true },
      });
      // A network retry must not renew an identical, still-pending proposal.
      if (existing?.digest === digest && existing.expiresAt > createdAt) {
        // Speech may have finished since the first proposal. Fresh recordings
        // already outlive the draft. Keep the original review deadline.
        if (JSON.stringify(existing.speechKeys ?? []) !== JSON.stringify(speechKeys))
          await tx.assistantDraft.update({ where, data: { speechKeys } });
        return true;
      }
      const expiresAt = new Date(createdAt.getTime() + lifetime);
      if (speechKeys.length) {
        const renewed = await tx.draftSpeech.updateMany({
          where: { projectId, key: { in: speechKeys }, claim: null, expiresAt: { gt: createdAt } },
          data: { expiresAt },
        });
        if (renewed.count !== speechKeys.length) throw new ToolError('SONG_CHANGED');
      }
      const data = {
        speechKeys,
        name,
        digest,
        version,
        changes,
        createdAt,
        expiresAt,
      };
      await tx.assistantDraft.upsert({
        where,
        create: { projectId, clientId, ...data },
        update: data,
        select: { digest: true },
      });
      return true;
    });
    return waiting ? { draft: digest, status: 'waiting', cues } : late;
  }

  async waiting(userId: string, projectId: string) {
    const project = await this.db.project.findFirst({
      where: { id: projectId, userId },
      select: {
        drafts: {
          where: { expiresAt: { gt: new Date() } },
          orderBy: { createdAt: 'desc' },
          select: {
            digest: true,
            version: true,
            clientId: true,
            name: true,
            speechKeys: true,
            createdAt: true,
            changes: true,
          },
        },
      },
    });
    if (!project) throw new NotFoundException({ code: 'PROJECT_NOT_FOUND' });
    return project.drafts.map(({ digest, clientId, changes, speechKeys, ...rest }) => ({
      id: digest,
      client: clientId,
      ...(speechKeys?.length && { speech: speechKeys }),
      ...rest,
      changes: changesSchema.parse(changes),
    }));
  }

  // Owner access only. Keep encoded pages below the hosted response limit.
  async recordings(userId: string, projectId: string, digest: string, offset: string) {
    const missing = () => new NotFoundException({ code: 'DRAFT_NOT_FOUND' });
    if (!hashPattern.test(digest) || !/^\d{1,3}$/.test(offset)) throw missing();
    const expiresAt = { gt: new Date() };
    const row = await this.db.assistantDraft.findFirst({
      where: { projectId, project: { userId }, digest, expiresAt },
      select: { speechKeys: true },
    });
    const keys = row?.speechKeys.slice(Number(offset), Number(offset) + 20);
    if (!keys?.length) throw missing();
    const entries = await this.db.draftSpeech.findMany({
      where: { projectId, key: { in: keys }, claim: null, expiresAt },
      select: { key: true, audio: true },
    });
    const byKey = new Map(entries.map((entry) => [entry.key, entry.audio]));
    const clips = [];
    let bytes = 0;
    for (const key of keys) {
      const audio = byKey.get(key);
      if (!audio) throw missing();
      bytes += audio.length;
      if (bytes > 2 * 1024 * 1024) break;
      clips.push({
        key,
        hash: createHash('sha256').update(audio).digest('hex'),
        base64: Buffer.from(audio).toString('base64'),
      });
    }
    return { clips };
  }

  async answer(userId: string, projectId: string, digest: string) {
    if (!hashPattern.test(digest)) throw new NotFoundException({ code: 'DRAFT_NOT_FOUND' });
    return this.db.$transaction(async (tx) => {
      if (!(await lockProject(tx, userId, projectId)))
        throw new NotFoundException({ code: 'PROJECT_NOT_FOUND' });
      // A displayed draft may already have been replaced in another tab.
      // Record the answer anyway and only delete the exact digest reviewed.
      if (!(await answered(tx, projectId, digest))) {
        const expiresAt = new Date(Date.now() + lifetime);
        await tx.draftAnswer.upsert({
          where: { projectId_digest: { projectId, digest } },
          create: { projectId, digest, expiresAt },
          update: { expiresAt },
        });
      }
      await tx.assistantDraft.deleteMany({ where: { projectId, digest } });
      return { success: true };
    });
  }
}
