import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { betterAuth } from 'better-auth';
import { AccountDatabase } from '../src/accounts/account-database.js';

test('Better Auth persists sessions and rolls back failed Prisma transactions', async (t) => {
  const connectionString = process.env.TEST_DATABASE_URL;
  assert.ok(connectionString, 'Set TEST_DATABASE_URL to a migrated disposable PostgreSQL database');
  t.mock.property(process, 'env', {
    DATABASE_URL: connectionString,
    AUTH_SECRET: randomUUID(),
    GOOGLE_OAUTH_CLIENT_ID: 'fixture',
    GOOGLE_OAUTH_CLIENT_SECRET: 'fixture',
  });
  const store = new AccountDatabase();
  const options = store.options;
  assert.ok(options);
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const email = `${randomUUID()}@example.test`;
  t.after(async () => {
    await store.onModuleDestroy();
    await db.user.deleteMany({ where: { email } });
    await db.$disconnect();
  });
  const auth = betterAuth({
    database: options.database,
    secret: options.secret,
    baseURL: 'http://localhost:3001',
    telemetry: { enabled: false },
    // Test-only local credentials exercise the adapter without a Google request.
    emailAndPassword: { enabled: true },
  });
  const { adapter } = await auth.$context;
  await assert.rejects(
    adapter.transaction(async (tx) => {
      await tx.create({
        model: 'verification',
        data: { identifier: email, value: 'fixture', expiresAt: new Date(Date.now() + 60000) },
      });
      throw new Error('abort fixture');
    }),
    /abort fixture/,
  );
  assert.equal(await db.verification.count({ where: { identifier: email } }), 0);

  const response = await auth.api.signUpEmail({
    body: { name: 'Fixture', email, password: randomUUID() },
    asResponse: true,
  });
  assert.equal(response.status, 200);
  const cookie = response.headers
    .getSetCookie()
    .map((v) => v.split(';')[0])
    .join('; ');
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.equal(session?.user.email, email);
  const userId = session!.user.id;
  const where = { userId };
  assert.equal(await db.account.count({ where }), 1);
  assert.equal(await db.session.count({ where }), 1);
  const localId = randomUUID();
  await db.project.create({ data: { id: randomUUID(), userId, localId } });
  await assert.rejects(db.project.create({ data: { id: randomUUID(), userId, localId } }), {
    code: 'P2002',
  });
  await db.user.delete({ where: { id: userId } });
  assert.equal(await db.project.count({ where }), 0);
  assert.equal(await db.account.count({ where }), 0);
  assert.equal(await db.session.count({ where }), 0);
});
