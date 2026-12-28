import assert from 'node:assert/strict';
import test from 'node:test';
import { AccountDatabase } from '../src/accounts/account-database.js';

const settings = {
  DATABASE_URL: 'postgresql://localhost/clickcue',
  AUTH_SECRET: 'x'.repeat(32),
  GOOGLE_OAUTH_CLIENT_ID: 'fixture',
  GOOGLE_OAUTH_CLIENT_SECRET: 'fixture',
};

test('missing or partial settings and previews leave account access off', async (t) => {
  t.mock.property(process, 'env', {});
  const store = new AccountDatabase();
  assert.equal(store.options, undefined);
  for (const key of Object.keys(settings)) {
    process.env = { ...settings, [key]: '  ' };
    assert.equal(store.options, undefined);
  }
  for (const DATABASE_URL of ['bad', 'https://localhost/db', 'postgres://localhost/']) {
    process.env = { ...settings, DATABASE_URL };
    assert.equal(store.options, undefined);
  }
  process.env = { ...settings, AUTH_SECRET: 'short' };
  assert.equal(store.options, undefined);
  process.env = { ...settings, VERCEL_ENV: 'preview' };
  assert.equal(store.options, undefined);
  await store.onModuleDestroy();
});

test('complete settings prepare Better Auth without contacting PostgreSQL', async (t) => {
  t.mock.property(process, 'env', settings);
  const store = new AccountDatabase();
  const options = store.options;
  assert.ok(options);
  assert.equal(options.google.clientId, settings.GOOGLE_OAUTH_CLIENT_ID);
  assert.equal(typeof options.database, 'function');
  await store.onModuleDestroy();
});
