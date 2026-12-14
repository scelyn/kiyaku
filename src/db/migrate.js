import { fileURLToPath } from 'node:url';
import { pool } from '../shared/db.js';
import { logger } from '../shared/logger.js';

/**
 * Verify that the imported kiyaku_db schema (23 tables + v_account_balances) is present.
 */
export async function runMigrations() {
  const { rows } = await pool.query(`
    SELECT
      (SELECT count(*)::int FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS table_count,
      to_regclass('public.v_account_balances') IS NOT NULL AS has_balance_view
  `);
  const { table_count: tableCount, has_balance_view: hasBalanceView } = rows[0];
  if (tableCount < 23 || !hasBalanceView) {
    throw new Error(
      `kiyaku_db schema is incomplete (tables=${tableCount}, hasBalanceView=${hasBalanceView}). Import database/exports/kiyaku_db.sql first.`
    );
  }
  logger.info({ tableCount, hasBalanceView }, 'Verified kiyaku_db schema');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runMigrations()
    .then(async () => {
      await pool.end();
      logger.info('Database schema check completed');
    })
    .catch(async (err) => {
      logger.error({ err }, 'Database schema check failed');
      await pool.end();
      process.exit(1);
    });
}
