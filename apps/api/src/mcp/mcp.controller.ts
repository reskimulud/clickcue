import {
  Body,
  Controller,
  Get,
  Headers as RequestHeader,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UnsupportedMediaTypeException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { sendResult } from '../accounts/account-response.js';
import { AccountExceptionFilter } from '../accounts/account-exception.filter.js';
import { AccountGuard, OwnerGuard } from '../accounts/account.guard.js';
import { AccountService } from '../accounts/account.service.js';
import { tokenForm } from './mcp.dto.js';
import { McpGuard } from './mcp.guard.js';
import { McpService } from './mcp.service.js';

const discovery = [
  '.well-known/oauth-protected-resource/mcp',
  '.well-known/oauth-authorization-server/account',
  'account/jwks',
  'account/oauth2/authorize',
];

async function send(reply: FastifyReply, response: Response) {
  for (const key of [
    'content-type',
    'www-authenticate',
    'location',
    'retry-after',
    'allow',
    'mcp-protocol-version',
  ]) {
    const value = response.headers.get(key);
    if (value) reply.header(key, value);
  }
  const cookies = response.headers.getSetCookie();
  if (cookies.length) reply.header('set-cookie', cookies);
  return reply.code(response.status).send(Buffer.from(await response.arrayBuffer()));
}

@Controller()
@UseFilters(AccountExceptionFilter)
@UseGuards(McpGuard)
export class McpController {
  constructor(
    @Inject(AccountService) private readonly accounts: AccountService,
    @Inject(McpService) private readonly mcp: McpService,
  ) {}

  @Get(discovery)
  async metadata(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    const headers = new Headers();
    if (req.url.startsWith('/account/oauth2/authorize'))
      headers.set('cookie', req.headers.cookie ?? '');
    const request = new Request(this.accounts.origin + req.url, { headers });
    return send(reply, await this.mcp.oauth(request));
  }

  @Get('account/oauth2/public-client')
  @UseGuards(AccountGuard, OwnerGuard)
  async client(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    const request = new Request(this.accounts.origin + req.url, {
      headers: { cookie: req.headers.cookie ?? '' },
    });
    return send(reply, await this.mcp.oauth(request));
  }

  @Post('account/assistants/request')
  @HttpCode(200)
  @UseGuards(AccountGuard)
  describe(@Body() input: unknown) {
    return this.mcp.describe(input);
  }

  @Post('account/assistants/sign-in')
  @HttpCode(200)
  @UseGuards(AccountGuard)
  async signIn(
    @Body() input: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
    @RequestHeader('cookie') cookie = '',
  ) {
    return sendResult(reply, await this.mcp.signIn(cookie, input));
  }

  @Post('account/oauth2/consent')
  @HttpCode(200)
  @UseGuards(AccountGuard, OwnerGuard)
  answer(@Body() input: unknown, @RequestHeader('cookie') cookie = '') {
    return this.mcp.answer(cookie, input);
  }

  @Post('account/oauth2/token')
  async token(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded')
      throw new UnsupportedMediaTypeException();
    const request = new Request(this.accounts.origin + '/account/oauth2/token', {
      method: 'POST',
      body: tokenForm(req.body),
    });
    return send(reply, await this.mcp.oauth(request));
  }

  @Get('mcp')
  challenge(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    return this.call(req, reply);
  }

  @Post('mcp')
  async call(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (
        typeof value === 'string' &&
        (name.startsWith('mcp-') || ['authorization', 'accept', 'content-type'].includes(name))
      )
        headers.set(name, value);
    }
    const request = new Request(this.accounts.origin + '/mcp', {
      method: req.method,
      headers,
      body: req.method === 'POST' ? JSON.stringify(req.body) : undefined,
    });
    return send(reply, await this.mcp.handle(request));
  }
}
