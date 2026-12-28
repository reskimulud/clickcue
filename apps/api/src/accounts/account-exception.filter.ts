import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { FastifyReply } from 'fastify';

// Only public error codes may cross this boundary. Provider and database errors can contain secrets.
@Catch()
export class AccountExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    if (error instanceof HttpException) {
      const body = error.getResponse();
      if (typeof body !== 'object' || !('code' in body))
        return reply.code(error.getStatus()).send();
      if (body.code === 'VERSION_CONFLICT' && 'head' in body)
        return reply.code(409).send({ code: body.code, head: body.head });
      if (body.code === 'STORAGE_QUOTA_EXCEEDED' && 'limitBytes' in body && 'overByBytes' in body)
        return reply.code(403).send({
          code: body.code,
          limitBytes: body.limitBytes,
          overByBytes: body.overByBytes,
        });
      if (body.code === 'MISSING_CLIPS' && 'missing' in body)
        return reply.code(422).send({ code: body.code, missing: body.missing });
      return reply.code(error.getStatus()).send({ code: body.code });
    }
    return reply.code(503).send({ code: 'ACCOUNT_UNAVAILABLE' });
  }
}
