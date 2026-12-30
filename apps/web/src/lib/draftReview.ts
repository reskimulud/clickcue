import { applyDraft } from '../../../api/src/contracts/draft';
import { hashPattern, revisionPattern } from '../../../api/src/contracts/song';
import { cloudApi, draftApi, SyncError, type WaitingDraft } from './cloudApi';
import { draftAudio } from './draftSpeech';
import { cleanProject } from './mcue';
import { SONG_SCHEMA, toCloudSong } from './songPayload';
import { describe } from './songSync';
import { idbGet, ProjectChanged, SAVE_KEY, saveForRedirect } from './storage';
import type { StudioSync } from './studioSync';
import { browserStore, LinkChanged, matches, type SyncRecord } from './syncStore';
import { newId, type Project, type Song } from './types';

type Context = ReturnType<StudioSync['draftContext']>;
const week = 7 * 86400000;

export function draftStatus(record: SyncRecord, version: string, head: string, digest: string) {
  if (version !== head) return 'stale';
  if (record.conflict || record.unknownBase) return 'conflict';
  if (record.attempt || digest !== record.sent || record.digest !== record.sent) return 'pending';
  if (record.base !== head) return 'update';
  return 'ready';
}

function metadata(draft: WaitingDraft) {
  const url = URL.parse(draft.client);
  const expires = Date.parse(draft.createdAt) + week;
  if (
    !url ||
    url.protocol !== 'https:' ||
    !hashPattern.test(draft.id) ||
    !revisionPattern.test(draft.version) ||
    typeof draft.name !== 'string' ||
    !Number.isFinite(expires)
  )
    throw new SyncError('rejected');
  return { host: url.host, name: draft.name, id: draft.id, version: draft.version, expires };
}

export async function reviewDrafts(
  { open, link, valid }: Context,
  signal: AbortSignal,
  preview: (song: Song) => Song = (song) => song,
) {
  const record = link.record;
  const { account: owner, project } = record;
  const api = draftApi(owner, signal);
  const history = () => cloudApi(owner, fetch, signal).project(project);
  const check = () => valid() && link.record === record && !record.removed && !signal.aborted;
  const [drafts, remote, { digest, local }] = await Promise.all([
    api.list(project),
    history(),
    describe(open),
  ]);
  if (!check() || remote.schema !== SONG_SCHEMA) throw new LinkChanged();

  // No flushing, saving, voice calls or sync retries on a preview.
  const before = local.song;
  return Promise.all(
    drafts.map(async (draft) => {
      const meta = metadata(draft);
      const reject = () => api.answer(project, meta.id);
      const row = { ...meta, reject };
      const status = draftStatus(record, draft.version, remote.head, digest);
      if (meta.expires <= Date.now()) return { ...row, status: 'expired' as const };
      if (link.mismatch) return { ...row, status: 'conflict' as const };
      if (status !== 'ready') return { ...row, status } as const;
      let after: typeof local.song;
      let audio = open.audio;
      try {
        // The owner endpoint validates every change. Rebuild through the wire
        // contract too, keeping original local references rather than wire names.
        if (!draft.changes.length || draft.changes.length > 200) throw new LinkChanged();
        const next = applyDraft(local.song, draft.changes, newId);
        const clean = toCloudSong(next, local.clips).song;
        after = { ...open.project.song, sections: clean.sections, cues: clean.cues };
        audio = await draftAudio(api, project, draft, before, after, open.audio);
        after = preview(after);
      } catch (error) {
        if (error instanceof SyncError && error.reason !== 'rejected') throw error;
        return { ...row, status: 'invalid' as const };
      }

      async function accept(apply: (song: Song, audio: typeof open.audio) => void) {
        if (!check()) throw new LinkChanged();
        // A known newer head always blocks. After losing connectivity the last
        // verified base is still protected by the server's normal conflict check.
        if (navigator.onLine) {
          try {
            const current = await history();
            if (current.head !== meta.version || current.schema !== SONG_SCHEMA)
              throw new LinkChanged();
          } catch (error) {
            if (!(error instanceof SyncError && error.reason === 'waiting')) throw error;
          }
        }
        const [saved, links] = await Promise.all([
          idbGet<Project>('kv', SAVE_KEY),
          browserStore.list(owner),
        ]);
        const durable = links.find((r) => r.localId === record.localId);
        const safe = () => check() && !link.mismatch && Date.now() < meta.expires;
        if (
          !safe() ||
          !matches(durable, record) ||
          !durable ||
          durable.sent !== record.sent ||
          durable.unknownBase ||
          saved?.id !== open.project.id ||
          JSON.stringify(saved.song) !== JSON.stringify(cleanProject(open.project, open.audio).song)
        )
          throw new ProjectChanged();
        const next = cleanProject({ ...open.project, song: after }, audio);
        await saveForRedirect(SAVE_KEY, next, audio, {
          current: saved,
          signal,
          draft: {
            valid: safe,
            answer: { owner, project, digest: meta.id, expires: meta.expires },
          },
        });
        apply(after, audio);
      }
      return { ...row, status: 'ready' as const, before, after, audio, accept };
    }),
  );
}

export type Review = Awaited<ReturnType<typeof reviewDrafts>>[number];
