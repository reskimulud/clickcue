import { Pool } from 'pg';
import { databaseUrl } from '../src/server/accounts';
import { migrate } from './migrations';

async function run() {
  const direction = process.argv[2];
  const connectionString = databaseUrl(process.env);
  if (!connectionString || (direction !== 'up' && direction !== 'down')) {
    console.error('Use up or down with a PostgreSQL DATABASE_URL outside preview deployments.');
    process.exitCode = 1;
    return;
  }
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10000 });
  try {
    await migrate(pool, direction);
    console.log(`Account migration (${direction}) complete.`);
  } finally {
    await pool.end();
  }
}

void run().catch((error: unknown) => {
  // Connection errors can include credentials. Only surface a safe SQLSTATE.
  const code = error instanceof Error && 'code' in error ? String(error.code) : '';
  console.error('Account migration failed.', /^[A-Z0-9]{5}$/.test(code) ? code : '');
  process.exitCode = 1;
});
