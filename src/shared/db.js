import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

const poolConfig = env.DATABASE_URL
  ? { connectionString: env.DATABASE_URL }
  : {
      host: env.PGHOST,
      port: env.PGPORT,
      user: env.PGUSER,
      password: env.PGPASSWORD,
      database: env.PGDATABASE,
    };

export const pool = new Pool({
  ...poolConfig,
  max: 15,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

/**
 * Execute a parameterized SQL query against the PostgreSQL pool.
 * @param {string} text
 * @param {unknown[]} [params]
 */
export function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Verify database connectivity for readiness probe.
 */
export async function checkDbConnection() {
  await pool.query('SELECT 1');
}

/**
 * Fetch the currently open cash session, if any.
 */
export async function findOpenCashSession() {
  const { rows } = await pool.query(
    `SELECT id, opened_by AS "openedBy", opening_cash AS "openingCash",
            status, opened_at AS "openedAt"
     FROM cash_sessions
     WHERE status = 'open'
     ORDER BY opened_at DESC
     LIMIT 1`
  );
  return rows[0] ?? null;
}
