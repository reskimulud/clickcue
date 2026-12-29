import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareLocalApi } from '../dev.js';

const local = 'postgresql://localhost/clickcue_dev';

test('local startup migrates configured PostgreSQL and only enables complete accounts', (t) => {
  const migrate = t.mock.fn((database: string) => database);
  assert.equal(prepareLocalApi({}, migrate), false);
  assert.equal(migrate.mock.callCount(), 0);
  assert.equal(prepareLocalApi({ DATABASE_URL: local }, migrate), false);
  assert.deepEqual(migrate.mock.calls[0].arguments, [local]);
  const env = {
    DATABASE_URL: 'postgresql://user:password@127.0.0.1:5432/clickcue_dev?schema=public',
    AUTH_SECRET: 'x'.repeat(32),
    GOOGLE_OAUTH_CLIENT_ID: 'id',
    GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
  };
  assert.deepEqual(prepareLocalApi(env, migrate), { sync: false, sharing: false, mcp: false });
  assert.deepEqual(prepareLocalApi({ ...env, SYNC_ENABLED: 'true' }, migrate), {
    sync: true,
    sharing: false,
    mcp: false,
  });
  assert.deepEqual(
    prepareLocalApi(
      { ...env, SYNC_ENABLED: 'true', SHARING_ENABLED: 'true', MCP_ENABLED: 'true' },
      migrate,
    ),
    { sync: true, sharing: true, mcp: true },
  );
  assert.deepEqual(migrate.mock.calls[1].arguments, [env.DATABASE_URL]);
  assert.throws(
    () =>
      prepareLocalApi(env, () => {
        throw new Error('migration failed');
      }),
    /migration failed/,
  );
});

test('local startup never migrates deployments or non-local databases', (t) => {
  const migrate = t.mock.fn();
  for (const env of [{ NODE_ENV: 'production' }, { VERCEL_ENV: 'preview' }, { VERCEL: '1' }]) {
    assert.throws(() => prepareLocalApi({ DATABASE_URL: local, ...env }, migrate));
  }
  for (const DATABASE_URL of [
    'invalid',
    'https://localhost/db',
    'postgres://localhost/',
    'postgresql://db.example.test/dev',
    'postgres://localhost@remote.test/dev',
    local + '?host=remote.test',
  ]) {
    assert.throws(() => prepareLocalApi({ DATABASE_URL }, migrate));
  }
  assert.equal(migrate.mock.callCount(), 0);
});
