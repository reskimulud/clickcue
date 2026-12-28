import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Pool } from 'pg';
import { accountDatabase, accountSettings, databaseUrl } from '../src/server/accounts';
import { migrate } from './migrations';

const settings = {
  DATABASE_URL: 'postgresql://localhost/clickcue',
  AUTH_SECRET: 'x'.repeat(32),
  GOOGLE_OAUTH_CLIENT_ID: 'fixture',
  GOOGLE_OAUTH_CLIENT_SECRET: 'fixture',
};

test('accounts require complete server settings outside previews', () => {
  assert.equal(accountSettings({}), undefined);
  for (const key of Object.keys(settings))
    assert.equal(accountSettings({ ...settings, [key]: '  ' }), undefined);
  for (const DATABASE_URL of ['bad', 'https://localhost/db', 'postgres://localhost/'])
    assert.equal(accountSettings({ ...settings, DATABASE_URL }), undefined);
  assert.equal(accountSettings({ ...settings, AUTH_SECRET: 'short' }), undefined);
  const preview = { ...settings, VERCEL_ENV: 'preview' };
  assert.equal(accountSettings(preview), undefined);
  assert.equal(databaseUrl(preview), undefined);
});

test('the runtime shares a lazy pool and does not migrate at startup', async (t) => {
  const original = process.env;
  process.env = { ...original, ...settings, VERCEL_ENV: 'development' };
  t.after(() => {
    process.env = original;
  });
  const accounts = accountDatabase();
  assert.ok(accounts);
  assert.equal(accounts.database, accountDatabase()?.database);
  assert.equal(accounts.database.totalCount, 0);
  delete process.env.AUTH_SECRET;
  assert.equal(accountDatabase(), undefined);
  await accounts.database.end();
});

test('PostgreSQL migrations are atomic, repeatable and reversible only before use', async (t) => {
  const connectionString = process.env.TEST_DATABASE_URL;
  assert.ok(connectionString, 'Set TEST_DATABASE_URL to a disposable PostgreSQL database');
  const schema = 'test_' + randomUUID().replaceAll('-', '');
  const admin = new Pool({ connectionString });
  await admin.query(`CREATE SCHEMA ${schema}`);
  const pool = new Pool({ connectionString, options: `-c search_path=${schema}` });
  t.after(async () => {
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });
  assert.equal((await pool.query('SELECT current_schema()')).rows[0].current_schema, schema);
  const tables = async () =>
    (await pool.query('SELECT tablename FROM pg_tables WHERE schemaname = current_schema()')).rows
      .map((row) => row.tablename)
      .sort();

  // A collision at the final statement must roll back every earlier CREATE.
  await pool.query('CREATE TABLE project (id text)');
  await assert.rejects(migrate(pool, 'up'), { code: '42P07' });
  assert.deepEqual(await tables(), ['project']);
  await pool.query('DROP TABLE project');

  await Promise.all([migrate(pool, 'up'), migrate(pool, 'up')]);
  await migrate(pool, 'up');
  assert.deepEqual(await tables(), [
    'account',
    'clickcue_migrations',
    'project',
    'session',
    'user',
    'verification',
  ]);
  assert.equal((await pool.query('SELECT * FROM clickcue_migrations')).rowCount, 1);
  await migrate(pool, 'down');
  assert.deepEqual(await tables(), ['clickcue_migrations']);
  await migrate(pool, 'up');

  await pool.query(`INSERT INTO "user" (id, name, email, "emailVerified")
    VALUES ('a', '', 'a@example.test', true), ('b', '', 'b@example.test', true)`);
  await pool.query("INSERT INTO project VALUES ('one','a','local'), ('two','b','local')");
  await assert.rejects(pool.query("INSERT INTO project VALUES ('three','a','local')"), {
    code: '23505',
  });
  await assert.rejects(migrate(pool, 'down'), /contain data/);
  await migrate(pool, 'up');
  await pool.query(`DELETE FROM "user" WHERE id = 'a'`);
  assert.deepEqual((await pool.query('SELECT id FROM project')).rows, [{ id: 'two' }]);
  await pool.query("UPDATE clickcue_migrations SET checksum = 'changed'");
  await assert.rejects(migrate(pool, 'up'), /history mismatch/);
});
