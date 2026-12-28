import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Post,
  Redirect,
  Req,
  Res,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AccountExceptionFilter } from './account-exception.filter.js';
import { GoogleSignInPipe, type GoogleSignInDto } from './account.dto.js';
import { AccountGuard, CurrentSession, OwnerGuard } from './account.guard.js';
import type { AccountSession } from './account.model.js';
import { AccountService } from './account.service.js';

function sendResult(
  reply: FastifyReply,
  result: { status: number; cookies: string[]; body: unknown },
) {
  if (result.cookies.length) reply.header('set-cookie', result.cookies);
  reply.code(result.status);
  return result.body;
}

@Controller('account')
@UseFilters(AccountExceptionFilter)
@UseGuards(AccountGuard)
export class AccountController {
  constructor(@Inject(AccountService) private readonly accounts: AccountService) {}

  @Post('sign-in/social')
  @HttpCode(200)
  async signIn(
    @Body(GoogleSignInPipe) input: GoogleSignInDto,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Headers('cookie') cookie = '',
  ) {
    return sendResult(reply, await this.accounts.signIn(cookie, input));
  }

  @Get('callback/google')
  @Redirect()
  async callback(@Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const query = new URL(req.url, this.accounts.origin).search;
    const result = await this.accounts.callback(req.headers.cookie ?? '', query);
    if (result.cookies.length) reply.header('set-cookie', result.cookies);
    return { url: result.url };
  }

  @Get('get-session')
  @Header('content-type', 'application/json')
  async session(@Headers('cookie') cookie = '') {
    const current = await this.accounts.session(cookie);
    return current ? { user: current.user } : 'null';
  }

  @Post('sign-out')
  @HttpCode(200)
  @UseGuards(OwnerGuard)
  async signOut(
    @CurrentSession() session: AccountSession,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { name, attributes } = await this.accounts.signOut(session);
    const secure = attributes.secure ? '; Secure' : '';
    reply.header('set-cookie', `${name}=; Path=/; Max-Age=0${secure}; HttpOnly; SameSite=Lax`);
    return { success: true };
  }

  @Post('revoke-other-sessions')
  @HttpCode(200)
  @UseGuards(OwnerGuard)
  async revokeOthers(
    @Res({ passthrough: true }) reply: FastifyReply,
    @Headers('cookie') cookie = '',
  ) {
    return sendResult(reply, await this.accounts.revokeOtherSessions(cookie));
  }

  @Post('delete-user')
  @HttpCode(200)
  @UseGuards(OwnerGuard)
  async deleteUser(
    @Res({ passthrough: true }) reply: FastifyReply,
    @Headers('cookie') cookie = '',
  ) {
    return sendResult(reply, await this.accounts.deleteUser(cookie));
  }
}
