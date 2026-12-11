import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { pool } from '../shared/db.js';
import { logger } from '../shared/logger.js';

const SEED_PRODUCTS = [
  { name: 'Seblak Original', category: 'seblak', sellingPrice: 12000, hppCost: 6500 },
  { name: 'Seblak Komplit', category: 'seblak', sellingPrice: 18000, hppCost: 10000 },
  { name: 'Topping Ceker', category: 'topping', sellingPrice: 4000, hppCost: 2000 },
  { name: 'Topping Bakso', category: 'topping', sellingPrice: 4000, hppCost: 2200 },
  { name: 'Topping Dumpling Keju', category: 'topping', sellingPrice: 5000, hppCost: 2800 },
  { name: 'Topping Makaroni', category: 'topping', sellingPrice: 3000, hppCost: 1200 },
  { name: 'Es Teh Manis', category: 'drink', sellingPrice: 5000, hppCost: 1800 },
  { name: 'Basreng Pedas', category: 'snack', sellingPrice: 8000, hppCost: 4200 },
];

/**
 * Seed initial owner/employee accounts and UMKM menu products idempotently.
 */
export async function runSeed() {
  const ownerPassword = process.env.SEED_OWNER_PASSWORD || 'kiyaku-owner-123';
  const employeePassword = process.env.SEED_EMPLOYEE_PASSWORD || 'kiyaku-kasir-123';

  const ownerHash = await bcrypt.hash(ownerPassword, 10);
  const employeeHash = await bcrypt.hash(employeePassword, 10);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO users (username, password_hash, role)
       VALUES ($1, $2, 'owner'), ($3, $4, 'employee')
       ON CONFLICT (username) DO NOTHING`,
      ['owner', ownerHash, 'kasir', employeeHash]
    );

    for (const item of SEED_PRODUCTS) {
      await client.query(
        `INSERT INTO products (name, category, selling_price, hpp_cost)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (name) DO NOTHING`,
        [item.name, item.category, item.sellingPrice, item.hppCost]
      );
    }

    await client.query('COMMIT');
    logger.info('Database seed completed');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runSeed()
    .then(async () => {
      await pool.end();
    })
    .catch(async (err) => {
      logger.error({ err }, 'Database seed failed');
      await pool.end();
      process.exit(1);
    });
}
