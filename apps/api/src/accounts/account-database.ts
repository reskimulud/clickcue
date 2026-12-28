import { Injectable, NotFoundException, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { prismaAdapter } from 'better-auth/adapters/prisma';

function settings(env: NodeJS.ProcessEnv) {
  if (env.VERCEL_ENV === 'preview') return;
  const connectionString = env.DATABASE_URL?.trim();
  const secret = env.AUTH_SECRET?.trim();
  const clientId = env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  if (!connectionString || !secret || secret.length < 32 || !clientId || !clientSecret) return;
  const url = URL.parse(connectionString);
  if (
    !url ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    url.pathname.length < 2
  )
    return;
  return { connectionString, secret, google: { clientId, clientSecret } };
}

/** Nest owns one lazy client per API instance. No connection or migration at startup. */
@Injectable()
export class AccountDatabase implements OnModuleDestroy {
  private client?: PrismaClient;

  get options() {
    const config = settings(process.env);
    if (!config) return;
    const { connectionString, secret, google } = config;
    this.client ??= new PrismaClient({
      adapter: new PrismaPg({ connectionString, max: 5, connectionTimeoutMillis: 5000 }),
    });
    return {
      secret,
      client: this.client,
      google,
      database: prismaAdapter(this.client, { provider: 'postgresql', transaction: true }),
    };
  }

  get required() {
    const options = this.options;
    if (!options) throw new NotFoundException();
    return options;
  }

  async onModuleDestroy() {
    await this.client?.$disconnect();
  }
}
