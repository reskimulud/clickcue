import type { DBAdapter } from 'better-auth';
import { cueCacheKey, normalizeCueText, type TtsRequest } from '../../web/src/lib/tts';
import { defaultCue, type CueAudio } from '../../web/src/lib/types';
import type { Assistant } from './assistants';
import { MAX_SPEECH_CHARACTERS, reword } from './draft';
import type { Line } from './draftSchema';
import { mp3Milliseconds } from './mp3';
import { problem, readVersion, rowId, type Clip, type Project } from './revisions';
import { clipHash } from './songPayload';
import type { Lengths } from './songView';

/** Asks the voice service for one recording. This is what costs money. */
export type Speak = (request: TtsRequest) => Promise<CueAudio>;

/** Speech that an assistant generated. It joins a song only with an accepted draft. */
export type Speech = {
  id: string;
  projectId: string;
  /** The audio key that Studio gives a cue with the same words and voice. */
  key: string;
  milliseconds: number;
  base64: string;
  expiresAt: Date;
};

const SPEECH_DAYS = 7;
export const speechExpiry = () => new Date(Date.now() + SPEECH_DAYS * 24 * 60 * 60_000);

/** Speech that waits for a draft of this song, without the recordings themselves. */
export const waitingSpeech = (adapter: DBAdapter, projectId: string) =>
  adapter.findMany<Pick<Speech, 'key' | 'milliseconds'>>({
    model: 'speech',
    where: [
      { field: 'projectId', value: projectId },
      { field: 'expiresAt', operator: 'gt', value: new Date() },
    ],
    select: ['key', 'milliseconds'],
    limit: 10_000,
  });

/** How long each recording is that the song has or could use. */
export async function speechLengths(
  adapter: DBAdapter,
  projectId: string,
  clips: Record<string, string>,
): Promise<Lengths> {
  const ids = [...new Set(Object.values(clips))].map((hash) => rowId(projectId, hash));
  const [speech, stored] = await Promise.all([
    waitingSpeech(adapter, projectId),
    ids.length
      ? adapter.findMany<Pick<Clip, 'id' | 'milliseconds'>>({
          model: 'clip',
          where: [{ field: 'id', operator: 'in', value: ids }],
          select: ['id', 'milliseconds'],
          limit: ids.length,
        })
      : [],
  ]);
  const lengths = new Map(stored.map(({ id, milliseconds }) => [id, milliseconds]));
  return new Map([
    ...speech.map(({ key, milliseconds }) => [key, milliseconds] as const),
    ...Object.entries(clips).map(
      ([key, hash]) => [key, lengths.get(rowId(projectId, hash)) ?? 0] as const,
    ),
  ]);
}

/** Takes characters from what the musician allowed, before any of them is spent. */
async function reserve(adapter: DBAdapter, { id, characters }: Assistant, needed: number) {
  const left = (used: number) => MAX_SPEECH_CHARACTERS - used;
  if (!needed) return left(characters);
  const updated = await adapter.incrementOne<Assistant>({
    model: 'assistant',
    where: [
      { field: 'id', value: id },
      { field: 'characters', operator: 'lte', value: left(needed) },
    ],
    increment: { characters: needed },
  });
  if (updated) return left(updated.characters);
  throw problem('FORBIDDEN', 'SPEECH_LIMIT', { charactersLeft: left(characters) });
}

/**
 * Generates the words that have no recording yet and returns how long each one
 * takes. A failed request still counts, because the provider may charge for it.
 */
export async function generateSpeech(
  adapter: DBAdapter,
  speak: Speak,
  assistant: Assistant,
  project: Project,
  lines: Line[],
) {
  const { song, clips } = await readVersion(adapter, project);
  const cues = lines.map(({ text, language, cue: id }) => {
    const cue = id === undefined ? defaultCue('') : song.cues.find((item) => item.id === id);
    if (!cue) throw problem('NOT_FOUND', 'UNKNOWN_CUE');
    return reword(cue, normalizeCueText(text), language);
  });
  const keys = await Promise.all(cues.map(cueCacheKey));
  const lengths = new Map(await speechLengths(adapter, project.id, clips));
  const missing = new Map(
    cues.map((cue, index) => [keys[index], cue] as const).filter(([key]) => !lengths.get(key)),
  );
  const needed = [...missing.values()].reduce((sum, { text }) => sum + text.length, 0);
  const charactersLeft = await reserve(adapter, assistant, needed);

  await adapter.deleteMany({
    model: 'speech',
    where: [{ field: 'expiresAt', operator: 'lte', value: new Date() }],
  });
  const results = await Promise.allSettled(
    [...missing].map(async ([key, { text, languageCode, voice, speakingRate }]) => {
      const { base64 } = await speak({ text, languageCode, voice, speakingRate });
      const milliseconds = (await clipHash(base64)) ? mp3Milliseconds(base64) : 0;
      if (!milliseconds) throw new Error('No usable recording.');
      const id = rowId(project.id, key);
      const row = { id, projectId: project.id, key, milliseconds, base64 };
      await adapter
        .create({
          model: 'speech',
          data: { ...row, expiresAt: speechExpiry() },
          forceAllowId: true,
        })
        .catch(async (error: unknown) => {
          // Another call for the same words was faster.
          const where = [{ field: 'id', value: id }];
          if (!(await adapter.findOne({ model: 'speech', where, select: ['id'] }))) throw error;
        });
      lengths.set(key, milliseconds);
    }),
  );
  // What worked is stored, so the same call again only generates the rest.
  if (results.some(({ status }) => status === 'rejected'))
    throw problem('SERVICE_UNAVAILABLE', 'SPEECH_UNAVAILABLE', { charactersLeft });
  return {
    lines: lines.map(({ text }, index) => ({ text, seconds: lengths.get(keys[index])! / 1000 })),
    charactersLeft,
  };
}
