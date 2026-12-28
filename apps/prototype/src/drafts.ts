import type { DBAdapter } from 'better-auth';
import { sha256Hex } from '../../web/src/lib/mcue';
import { applyDraft, attachSpeech } from './draft';
import type { Change } from './draftSchema';
import { problem, readVersion, type Project } from './revisions';
import { speechExpiry, speechLengths } from './speech';
import { describeSong } from './songView';

/** Changes that wait for the musician. The song and its versions know nothing of them. */
export type Draft = {
  /** One waiting draft for each assistant and song. An answered one is kept by its digest. */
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
  /** Kept without its changes, so a repeated request cannot bring it back. */
  answered: boolean;
};

const DRAFT_DAYS = 7;

export const waitingDrafts = (adapter: DBAdapter, projectId: string) =>
  adapter.findMany<Draft>({
    model: 'draft',
    where: [
      { field: 'projectId', value: projectId },
      { field: 'answered', value: false },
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

const answered = (adapter: DBAdapter, digest: string) =>
  adapter.findOne<Draft>({ model: 'draft', where: [{ field: 'id', value: digest }] });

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
  const where = [{ field: 'id', value: id }];
  await adapter.deleteMany({
    model: 'draft',
    where: [{ field: 'expiresAt', operator: 'lte', value: new Date() }],
  });
  if (await answered(adapter, digest)) return { draft: digest, status: 'answered' };
  if (project.head !== version) throw problem('CONFLICT', 'SONG_CHANGED');

  const { song, clips } = await readVersion(adapter, project);
  // Keeping the assistant's own names lets it find its new cues in the answer.
  const next = applyDraft(song, changes, (given) => given);
  const lengths = await speechLengths(adapter, project.id, clips);
  const spoken = await attachSpeech(next, (key) => lengths.has(key));

  const createdAt = new Date();
  const draft = {
    projectId: project.id,
    digest,
    version,
    clientId,
    assistant: name,
    changes: content,
    createdAt,
    expiresAt: new Date(createdAt.getTime() + DRAFT_DAYS * 24 * 60 * 60_000),
    answered: false,
  };
  const replace = () => adapter.update<Draft>({ model: 'draft', where, update: draft });
  if (!(await replace()))
    await adapter
      .create({ model: 'draft', data: { id, ...draft }, forceAllowId: true })
      .catch(async (error: unknown) => {
        // Another request of this assistant was faster.
        if (!(await replace())) throw error;
      });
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

/** Ends a draft after the musician accepted or rejected it. */
export async function answerDraft(adapter: DBAdapter, projectId: string, digest: string) {
  const where = [
    { field: 'digest', value: digest },
    { field: 'projectId', value: projectId },
    { field: 'answered', value: false },
  ];
  const draft = await adapter.findOne<Draft>({ model: 'draft', where });
  if (!draft) return;
  // A row of its own, so that the next draft of this assistant cannot replace the answer.
  const data = { ...draft, id: digest, answered: true, changes: '' };
  await adapter
    .create({ model: 'draft', data, forceAllowId: true })
    .catch(async (error: unknown) => {
      // The musician answered in two places at once.
      if (!(await answered(adapter, digest))) throw error;
    });
  await adapter.deleteMany({ model: 'draft', where });
}
