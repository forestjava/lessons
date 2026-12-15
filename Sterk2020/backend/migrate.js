'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'sterk2020',
  user: process.env.DB_USER || 'sterkuser',
  password: process.env.DB_PASSWORD
});

const MIGRATIONS_DIR = path.join(__dirname, '..', 'database', 'migrations');
const LOCK_ID = 440044;

function checksum(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function migrationSql(content, filename) {
  const sql = content
    .replace(/^\uFEFF/, '')
    .replace(/^\s*BEGIN\s*;\s*/i, '')
    .replace(/\s*COMMIT\s*;\s*$/, '');

  if (!sql.trim()) {
    throw new Error(`Migration is empty: ${filename}`);
  }
  return sql;
}

async function runMigrations() {
  if (!process.env.DB_PASSWORD) {
    throw new Error('DB_PASSWORD is required; refusing to connect without an explicit password.');
  }

  const client = await pool.connect();
  let lockAcquired = false;

  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    lockAcquired = true;

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const filenames = fs.readdirSync(MIGRATIONS_DIR)
      .filter(name => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
      .sort();

    for (const filename of filenames) {
      const content = fs.readFileSync(path.join(MIGRATIONS_DIR, filename), 'utf8');
      const fileChecksum = checksum(content);
      const existing = await client.query(
        'SELECT checksum FROM schema_migrations WHERE filename = $1',
        [filename]
      );

      if (existing.rows.length) {
        if (existing.rows[0].checksum !== fileChecksum) {
          throw new Error(
            `Checksum mismatch for applied migration ${filename}. ` +
            'Do not edit an applied migration; create a new numbered migration.'
          );
        }
        console.log(`Migration already applied: ${filename}`);
        continue;
      }

      await client.query('BEGIN');
      try {
        await client.query(migrationSql(content, filename));
        await client.query(
          'INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)',
          [filename, fileChecksum]
        );
        await client.query('COMMIT');
        console.log(`Migration applied: ${filename}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Migration failed: ${filename}: ${error.message}`);
      }
    }
  } finally {
    if (lockAcquired) {
      await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
    }
    client.release();
  }
}

runMigrations()
  .then(() => console.log('Database migrations completed.'))
  .catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
