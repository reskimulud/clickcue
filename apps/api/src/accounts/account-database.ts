import { Injectable, NotFoundException, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { stagingApi, stagingDeployment, stagingWeb } from '../contracts/staging.js';
import { settings } from './account-settings.js';

export function blockedPreview(env: NodeJS.ProcessEnv) {
  return (
    env.VERCEL_ENV === 'preview' &&
    !(
      stagingDeployment(env, stagingApi) &&
      env.ACCOUNT_ORIGIN === stagingWeb &&
      env.WEB_ORIGIN === stagingWeb
    )
  );
}

/** Nest owns one lazy client per API instance. No connection or migration at startup. */
@Injectable()
export class AccountDatabase implements OnModuleDestroy {
  private client?: PrismaClient;

  get options() {
    if (blockedPreview(process.env)) return;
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
