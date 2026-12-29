import type { FastifyReply } from 'fastify';

export function sendResult(
  reply: FastifyReply,
  result: { status: number; cookies: string[]; body: unknown },
) {
  if (result.cookies.length) reply.header('set-cookie', result.cookies);
  reply.code(result.status);
  return result.body;
}
