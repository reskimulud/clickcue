import { Injectable, UnprocessableEntityException, type PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import { DRAFT_SCOPE, READ_SCOPE } from './mcp.model.js';

function invalid(): never {
  throw new UnprocessableEntityException({ code: 'INVALID_ASSISTANT' });
}

function identity(value: string) {
  const url = URL.parse(value);
  return (
    url?.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !value.includes('#') &&
    !value.includes('\\')
  );
}

const choice = z.strictObject({
  client: z.string().max(2048).refine(identity),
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

// CIMD validates the document and the exact redirect URI. ClickCue also requires
// an HTTPS callback on the identity's own origin, including the port.
export function returnOrigin(query: URLSearchParams) {
  const client = query.get('client_id');
  const redirect = query.get('redirect_uri');
  if (
    !client ||
    !redirect ||
    client.length > 2048 ||
    !identity(client) ||
    !identity(redirect) ||
    query.getAll('client_id').length !== 1 ||
    query.getAll('redirect_uri').length !== 1 ||
    new URL(client).origin !== new URL(redirect).origin
  )
    invalid();
  return new URL(client).origin;
}

const signedQuery = z.string().min(1).max(16384);

export function requestedClient(input: unknown) {
  const result = z.strictObject({ oauth_query: signedQuery }).safeParse(input);
  if (!result.success) invalid();
  const { oauth_query } = result.data;
  const query = new URLSearchParams(oauth_query);
  returnOrigin(query);
  const scopes = query.get('scope')?.split(' ') ?? [];
  if (!query.get('sig') || !scopes.includes(READ_SCOPE)) invalid();
  return { oauth_query, client_id: query.get('client_id')!, drafts: scopes.includes(DRAFT_SCOPE) };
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
  return { body: result.data, origin: returnOrigin(query) };
}

// Preserve individual OAuth form values. Never coerce duplicate fields into a single value.
export function tokenForm(input: unknown) {
  const form = z.record(z.string(), z.string()).safeParse(input);
  if (!form.success) invalid();
  return new URLSearchParams(form.data);
}
