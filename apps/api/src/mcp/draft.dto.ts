import * as z from 'zod';
import type { Change } from '../contracts/draft.js';
import { TICKS_PER_BEAT } from '../contracts/song-view.js';

const text = (length: number) =>
  z
    .string()
    .min(1)
    .max(length)
    .refine((value) => !!value.trim() && !value.includes('\0') && !/\p{Surrogate}/u.test(value));

const id = text(128);
const after = id.nullable().describe('The section to place it after, or null for the start.');
const section = {
  name: text(40),
  bpm: z.number().min(20).max(320),
  beatsPerBar: z.int().min(1).max(16),
  beatUnit: z.literal([4, 8]),
  bars: z.int().min(1).max(999),
  subdivision: z.literal([1, 2]).describe('Clicks per beat.'),
};
const cue = {
  section: id,
  bar: z.int().min(1).max(999).describe('Counted from 1 inside its section.'),
  beat: z.int().min(1).max(16),
  tick: z
    .int()
    .min(0)
    .max(TICKS_PER_BEAT - 1)
    .describe(`Position after the beat. A beat has ${TICKS_PER_BEAT} ticks.`),
  text: text(300).describe('The words that are spoken.'),
  language: z
    .string()
    .max(35)
    .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/)
    .describe('For example en-US or id-ID.'),
};
const action = <T extends string>(name: T) => z.literal(name);

/**
 * The only edits an assistant can propose. Strict objects refuse every other
 * field, so a draft cannot touch the mix, voices, recordings or their files.
 */
const changeSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: action('add_section'),
    id: id.describe('A name of your choice for this new section in later changes.'),
    after,
    ...section,
  }),
  z.strictObject({ action: action('update_section'), id, ...z.object(section).partial().shape }),
  z.strictObject({ action: action('move_section'), id, after }),
  z.strictObject({ action: action('remove_section'), id }).describe('Also removes its cues.'),
  z.strictObject({ action: action('add_cue'), ...cue, tick: cue.tick.optional() }),
  z.strictObject({ action: action('update_cue'), id, ...z.object(cue).partial().shape }),
  z.strictObject({ action: action('remove_cue'), id }),
]) satisfies z.ZodType<Change>;
export const changesSchema = z.array(changeSchema).min(1).max(200);

export type { Change };

const song = id.describe('The id from list_songs.');
export const readInput = z.strictObject({ song });
export const proposalInput = z.strictObject({
  song,
  version: id.describe('The version from read_song.'),
  changes: changesSchema,
});
export type Proposal = z.infer<typeof proposalInput>;

const line = z.strictObject({
  text: cue.text,
  language: cue.language,
  cue: id.optional().describe('Use this existing cue’s voice and speed for the requested words.'),
});
export const speechInput = z.strictObject({ song, lines: z.array(line).min(1).max(20) });
export type SpeechInput = z.infer<typeof speechInput>;
