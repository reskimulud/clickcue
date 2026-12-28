import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Pool } from 'pg';

const versions = ['001-accounts'];

function sql(name: string) {
  return readFile(new URL(`./${name}.sql`, import.meta.url), 'utf8');
}

/** Apply pending versions together, or undo just the latest applied version. */
export async function migrate(pool: Pool, direction: 'up' | 'down') {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('clickcue:migrations'))");
    await client.query(`CREATE TABLE IF NOT EXISTS clickcue_migrations (
      version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const { rows } = await client.query<{ version: string; checksum: string }>(
      'SELECT version, checksum FROM clickcue_migrations ORDER BY version',
    );
    if (rows.length > versions.length) throw new Error('Unexpected migration history');
    for (const [index, version] of versions.entries()) {
      const source = await sql(version);
      const checksum = createHash('sha256').update(source).digest('hex');
      const applied = rows[index];
      if (applied) {
        if (applied.version !== version || applied.checksum !== checksum)
          throw new Error('Migration history mismatch');
        if (direction === 'down' && index === rows.length - 1) {
          await client.query(await sql(`${version}.down`));
          await client.query('DELETE FROM clickcue_migrations WHERE version = $1', [version]);
        }
      } else if (direction === 'up') {
        await client.query(source);
        await client.query('INSERT INTO clickcue_migrations (version, checksum) VALUES ($1, $2)', [
          version,
          checksum,
        ]);
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
