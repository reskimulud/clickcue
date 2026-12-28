import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { FastifyReply } from 'fastify';

// Only public error codes may cross this boundary. Provider and database errors can contain secrets.
@Catch()
export class AccountExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    if (error instanceof HttpException) {
      const body = error.getResponse();
      return reply
        .code(error.getStatus())
        .send(typeof body === 'object' && 'code' in body ? { code: body.code } : undefined);
    }
    return reply.code(503).send({ code: 'ACCOUNT_UNAVAILABLE' });
  }
}
