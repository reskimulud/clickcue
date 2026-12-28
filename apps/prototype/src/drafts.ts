import type { DBAdapter, DBTransactionAdapter } from 'better-auth';
import { sha256Hex } from '../../web/src/lib/mcue';
import { applyDraft, attachSpeech } from './draft';
import type { Change } from './draftSchema';
import { problem, readVersion, rowId, type Project } from './revisions';
import { speechExpiry, speechLengths } from './speech';
import { describeSong } from './songView';

/** Changes that wait for the musician. The song and its versions know nothing of them. */
export type Draft = {
  /** One assistant has one draft for a song. A new one takes the place of the last. */
  id: string;
  projectId: string;
  /** Names these exact changes, so an answer never ends a draft nobody looked at. */
  digest: string;
  /** The version the assistant read. The draft fits no other one. */
  version: string;
  clientId: string;
  assistant: string;
  changes: string;
  createdAt: Date;
  expiresAt: Date;
};

/** A digest the musician accepted or rejected, so a repeated request cannot bring it back. */
export type Answer = { id: string; projectId: string; expiresAt: Date };

const DRAFT_DAYS = 7;
const expiry = () => new Date(Date.now() + DRAFT_DAYS * 24 * 60 * 60_000);

/**
 * Lets one request at a time decide about the drafts of a song. The update
 * changes nothing, but the database holds that row until the work is stored.
 */
const inTurn = <T>(
  adapter: DBAdapter,
  projectId: string,
  work: (tx: DBTransactionAdapter, head?: string) => Promise<T>,
) =>
  adapter.transaction(async (tx) => {
    const project = await tx.incrementOne<Project>({
      model: 'project',
      where: [{ field: 'id', value: projectId }],
      increment: { version: 0 },
    });
    return work(tx, project?.head);
  });

export const waitingDrafts = (adapter: DBAdapter, projectId: string) =>
  adapter.findMany<Draft>({
    model: 'draft',
    where: [
      { field: 'projectId', value: projectId },
      { field: 'expiresAt', operator: 'gt', value: new Date() },
    ],
    sortBy: { field: 'createdAt', direction: 'desc' },
  });

/** The current version, when its cues stop speaking, and the draft this assistant sent. */
export async function readSong(adapter: DBAdapter, project: Project, clientId: string) {
  const { song, clips } = await readVersion(adapter, project);
  const [lengths, drafts] = await Promise.all([
    speechLengths(adapter, project.id, clips),
    waitingDrafts(adapter, project.id),
  ]);
  const own = drafts.find((draft) => draft.clientId === clientId);
  const { id, title, head: version } = project;
  return {
    id,
    title,
    version,
    ...describeSong(song, lengths),
    draft: own && { version: own.version, changes: JSON.parse(own.changes) as Change[] },
  };
}

/** Checks and stores a draft. The same draft sent twice stays one draft. */
export async function proposeDraft(
  adapter: DBAdapter,
  project: Project,
  { clientId, name }: { clientId: string; name: string },
  { version, changes }: { version: string; changes: Change[] },
) {
  const content = JSON.stringify(changes);
  const digest = await sha256Hex(JSON.stringify([project.id, version, clientId, content]));
  const id = await sha256Hex(JSON.stringify([project.id, clientId]));
  for (const model of ['draft', 'answer'])
    await adapter.deleteMany({
      model,
      where: [{ field: 'expiresAt', operator: 'lte', value: new Date() }],
    });
  /** Whether the musician answered this draft. If not, the song has to be unchanged. */
  const answered = async (db: DBTransactionAdapter, head?: string) => {
    const where = [{ field: 'id', value: rowId(project.id, digest) }];
    if (await db.findOne<Answer>({ model: 'answer', where })) return true;
    if (head !== version) throw problem('CONFLICT', 'SONG_CHANGED');
    return false;
  };
  const late = { draft: digest, status: 'answered' };
  if (await answered(adapter, project.head)) return late;

  const { song, clips } = await readVersion(adapter, project);
  // Keeping the assistant's own names lets it find its new cues in the answer.
  const next = applyDraft(song, changes, (given) => given);
  const lengths = await speechLengths(adapter, project.id, clips);
  const spoken = await attachSpeech(next, (key) => lengths.has(key));

  const draft = {
    projectId: project.id,
    digest,
    version,
    clientId,
    assistant: name,
    changes: content,
    createdAt: new Date(),
    expiresAt: expiry(),
  };
  // The answer or a new version may have arrived since the first look.
  const stored = await inTurn(adapter, project.id, async (tx, head) => {
    if (await answered(tx, head)) return false;
    const where = [{ field: 'id', value: id }];
    if (!(await tx.update<Draft>({ model: 'draft', where, update: draft })))
      await tx.create({ model: 'draft', data: { id, ...draft }, forceAllowId: true });
    return true;
  });
  if (!stored) return late;
  // Speech stays for as long as the draft that uses it.
  const used = spoken.cues.flatMap(({ audioKey }) => audioKey ?? []);
  if (used.length)
    await adapter.updateMany({
      model: 'speech',
      where: [
        { field: 'projectId', value: project.id },
        { field: 'key', operator: 'in', value: used },
      ],
      update: { expiresAt: speechExpiry() },
    });

  const before = new Set(song.cues.map((cue) => JSON.stringify(cue)));
  const touched = new Set(
    next.cues.filter((cue) => !before.has(JSON.stringify(cue))).map((cue) => cue.id),
  );
  const { cues } = describeSong(spoken, lengths);
  return {
    draft: digest,
    status: 'waiting',
    cues: cues.filter((cue) => touched.has(cue.id) || cue.overlaps || cue.ends === null),
  };
}

/**
 * Ends a draft after the musician accepted or rejected it. This also counts for
 * a draft that a newer one replaced while it was on screen.
 */
export async function answerDraft(adapter: DBAdapter, projectId: string, digest: string) {
  if (!/^[\da-f]{64}$/.test(digest)) throw problem('NOT_FOUND', 'DRAFT_NOT_FOUND');
  const answer = { id: rowId(projectId, digest), projectId, expiresAt: expiry() };
  const where = [{ field: 'id', value: answer.id }];
  await inTurn(adapter, projectId, async (tx) => {
    if (!(await tx.findOne<Answer>({ model: 'answer', where })))
      await tx.create({ model: 'answer', data: answer, forceAllowId: true });
    await tx.deleteMany({
      model: 'draft',
      where: [
        { field: 'digest', value: digest },
        { field: 'projectId', value: projectId },
      ],
    });
  });
}
