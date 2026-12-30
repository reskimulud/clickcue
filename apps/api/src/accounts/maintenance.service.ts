import { createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { AccountDatabase } from './account-database.js';
import { StorageService } from './storage.service.js';

// Allow a recipient to fetch a 200-cue song without consuming the account budget.
const perMinute = {
  account: 60,
  sync: 60,
  shareAddress: 300,
  shareLink: 600,
  mcpAddress: 120,
  mcpClient: 60,
};

function cronAuthorized(authorization?: string) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || !authorization) return false;
  const actual = Buffer.from(authorization);
  const expected = Buffer.from(`Bearer ${secret}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

@Injectable()
export class MaintenanceService {
  constructor(
    @Inject(AccountDatabase) private readonly store: AccountDatabase,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  async allowed(scope: keyof typeof perMinute, key: string) {
    const { client: db, secret } = this.store.required;
    const minute = Math.floor(Date.now() / 60_000);
    // Rotate the bucket ID each minute and keep the address and user ID out of storage.
    const id = createHmac('sha256', secret).update(`${scope}:${minute}:${key}`).digest('hex');
    const bucket = await db.accountLimit.upsert({
      where: { id },
      create: { id, count: 1, expiresAt: new Date((minute + 1) * 60_000) },
      update: { count: { increment: 1 } },
    });
    return bucket.count <= perMinute[scope];
  }

  async cleanup(authorization?: string) {
    if (!cronAuthorized(authorization)) throw new NotFoundException();
    const db = this.store.options?.client;
    // Previews never run against a real database. A configured scheduler on
    // a live host must see a failure if its database settings are incomplete.
    if (!db) {
      if (process.env.VERCEL_ENV === 'preview') return;
      throw new ServiceUnavailableException();
    }
    const where = { expiresAt: { lte: new Date() } };
    await db.$transaction([
      db.session.deleteMany({ where }),
      db.verification.deleteMany({ where }),
      db.accountLimit.deleteMany({ where }),
      db.assistant.deleteMany({ where }),
      db.assistantDraft.deleteMany({ where }),
      db.draftSpeech.deleteMany({ where }),
      db.draftAnswer.deleteMany({ where }),
      db.oauthClientAssertion.deleteMany({ where }),
      db.oauthAccessToken.deleteMany({ where }),
      db.oauthRefreshToken.deleteMany({ where }),
    ]);
    await this.storage.cleanup();
  }
}
