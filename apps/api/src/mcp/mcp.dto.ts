import { Injectable, UnprocessableEntityException, type PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import { assistantClient, assistantRedirect } from '../contracts/assistant-redirect.js';
import { DRAFT_SCOPE, READ_SCOPE } from './mcp.model.js';

function invalid(): never {
  throw new UnprocessableEntityException({ code: 'INVALID_ASSISTANT' });
}

const choice = z.strictObject({
  client: z.string().refine(assistantClient),
  songs: z
    .array(z.uuid())
    .min(1)
    .max(50)
    .refine((ids) => new Set(ids).size === ids.length),
  drafts: z.boolean().default(false),
  speech: z.boolean().default(false),
});
export type ConnectionDto = z.infer<typeof choice>;

@Injectable()
export class ConnectionPipe implements PipeTransform<unknown, ConnectionDto> {
  transform(value: unknown) {
    const result = choice.safeParse(value);
    if (!result.success || (result.data.speech && !result.data.drafts)) invalid();
    return result.data;
  }
}

export function requireRedirect(query: URLSearchParams) {
  return assistantRedirect(query) ?? invalid();
}

const signedQuery = z.string().min(1).max(16384);

export function requestedClient(input: unknown) {
  const result = z.strictObject({ oauth_query: signedQuery }).safeParse(input);
  if (!result.success) invalid();
  const { oauth_query } = result.data;
  const query = new URLSearchParams(oauth_query);
  const { clientId } = requireRedirect(query);
  const scopes = query.get('scope')?.split(' ') ?? [];
  if (!query.get('sig') || !scopes.includes(READ_SCOPE)) invalid();
  return { oauth_query, client_id: clientId, drafts: scopes.includes(DRAFT_SCOPE) };
}

const answer = z.strictObject({
  oauth_query: signedQuery,
  accept: z.boolean(),
  scope: z.enum([READ_SCOPE, READ_SCOPE + ' ' + DRAFT_SCOPE]).optional(),
});

export function consent(value: unknown) {
  const result = answer.safeParse(value);
  if (!result.success || result.data.accept !== !!result.data.scope) invalid();
  const query = new URLSearchParams(result.data.oauth_query);
  if (!query.has('sig')) invalid();
  return { body: result.data, callback: requireRedirect(query).callback };
}

// Preserve individual OAuth form values. Never coerce duplicate fields into a single value.
export function tokenForm(input: unknown) {
  const form = z.record(z.string(), z.string()).safeParse(input);
  if (!form.success) invalid();
  return new URLSearchParams(form.data);
}
