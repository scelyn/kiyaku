import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { pool } from '../shared/db.js';
import { logger } from '../shared/logger.js';

/**
 * Seed initial ADMIN_PUSAT/KASIR users, outlet assignments, and sample HPP catalog idempotently for kiyaku_db.
 */
export async function runSeed() {
  const ownerPassword = process.env.SEED_OWNER_PASSWORD || 'kiyaku-owner-123';
  const employeePassword = process.env.SEED_EMPLOYEE_PASSWORD || 'kiyaku-kasir-123';

  const ownerHash = await bcrypt.hash(ownerPassword, 10);
  const kasirHash = await bcrypt.hash(employeePassword, 10);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: rolesRows } = await client.query(`SELECT id, code FROM roles`);
    const roleMap = new Map(rolesRows.map((r) => [r.code, r.id]));
    const adminRoleId = roleMap.get('ADMIN_PUSAT');
    const kasirRoleId = roleMap.get('KASIR');
    if (!adminRoleId || !kasirRoleId) {
      throw new Error('Required roles ADMIN_PUSAT and KASIR are missing in kiyaku_db');
    }

    await client.query(
      `INSERT INTO users (role_id, name, email, password_hash)
       VALUES ($1, 'Siti Rahmawati', 'owner@kiyaku.id', $2),
              ($3, 'Kasir Kiyaku', 'kasir@kiyaku.id', $4)
       ON CONFLICT (email) DO NOTHING`,
      [adminRoleId, ownerHash, kasirRoleId, kasirHash]
    );

    const { rows: usersRows } = await client.query(
      `SELECT id, email FROM users WHERE email IN ('owner@kiyaku.id', 'kasir@kiyaku.id')`
    );
    const userByEmail = new Map(usersRows.map((u) => [u.email, u.id]));
    const ownerId = userByEmail.get('owner@kiyaku.id');
    const kasirId = userByEmail.get('kasir@kiyaku.id');

    const { rows: outletRows } = await client.query(`SELECT id, code FROM outlets ORDER BY id ASC`);
    for (const outlet of outletRows) {
      if (ownerId) {
        await client.query(
          `INSERT INTO user_outlets (user_id, outlet_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [ownerId, outlet.id]
        );
      }
    }
    if (kasirId && outletRows[0]) {
      await client.query(
        `INSERT INTO user_outlets (user_id, outlet_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [kasirId, outletRows[0].id]
      );
    }

    const { rows: existingProducts } = await client.query(`SELECT count(*)::int AS cnt FROM products`);
    if (existingProducts[0].cnt === 0) {
      await client.query(
        `INSERT INTO categories (name) VALUES ('Seblak'), ('Snack'), ('Minuman') ON CONFLICT (name) DO NOTHING`
      );
      const { rows: catRows } = await client.query(`SELECT id, name FROM categories`);
      const catMap = new Map(catRows.map((c) => [c.name, c.id]));

      const ingredients = [
        ['ING-KERUPUK', 'Kerupuk Seblak', 'gram', 35],
        ['ING-BUMBU', 'Bumbu Kencur Spesial', 'porsi', 2500],
        ['ING-CEKER', 'Ceker Ayam', 'pcs', 1500],
        ['ING-TEH', 'Teh & Gula', 'porsi', 1800],
        ['ING-BASRENG', 'Basreng Mentah', 'gram', 40],
      ];
      for (const [code, name, unit, cost] of ingredients) {
        await client.query(
          `INSERT INTO ingredients (code, name, unit, latest_unit_cost)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (code) DO NOTHING`,
          [code, name, unit, cost]
        );
      }
      const { rows: ingRows } = await client.query(`SELECT id, code FROM ingredients`);
      const ingMap = new Map(ingRows.map((i) => [i.code, i.id]));

      const { rows: chRows } = await client.query(`SELECT id, code FROM sales_channels`);
      const chMap = new Map(chRows.map((c) => [c.code, c.id]));

      const products = [
        {
          sku: 'KYK-SBL-01',
          name: 'Seblak Original',
          category: 'Seblak',
          unit: 'porsi',
          hppMethod: 'FIXED',
          prices: { OFFLINE: 12000, WHATSAPP: 12000, GOFOOD: 15000, GRABFOOD: 15000 },
          recipe: [
            ['ING-KERUPUK', 100, 'gram'],
            ['ING-BUMBU', 1, 'porsi'],
          ],
        },
        {
          sku: 'KYK-SBL-02',
          name: 'Seblak Komplit',
          category: 'Seblak',
          unit: 'porsi',
          hppMethod: 'FIXED',
          prices: { OFFLINE: 18000, WHATSAPP: 18000, GOFOOD: 22000, GRABFOOD: 22000 },
          recipe: [
            ['ING-KERUPUK', 120, 'gram'],
            ['ING-BUMBU', 1, 'porsi'],
            ['ING-CEKER', 2, 'pcs'],
          ],
        },
        {
          sku: 'KYK-SNK-01',
          name: 'Basreng Pedas',
          category: 'Snack',
          unit: 'porsi',
          hppMethod: 'FIXED',
          prices: { OFFLINE: 8000, WHATSAPP: 8000, GOFOOD: 10000, GRABFOOD: 10000 },
          recipe: [['ING-BASRENG', 100, 'gram']],
        },
        {
          sku: 'KYK-DRK-01',
          name: 'Es Teh Manis',
          category: 'Minuman',
          unit: 'cup',
          hppMethod: 'FIXED',
          prices: { OFFLINE: 5000, WHATSAPP: 5000, GOFOOD: 7000, GRABFOOD: 7000 },
          recipe: [['ING-TEH', 1, 'porsi']],
        },
      ];

      for (const p of products) {
        const { rows: pRows } = await client.query(
          `INSERT INTO products (category_id, sku, name, unit, hpp_method)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (sku) DO NOTHING
           RETURNING id`,
          [catMap.get(p.category), p.sku, p.name, p.unit, p.hppMethod]
        );
        const productId = pRows[0]?.id;
        if (!productId) continue;

        for (const [chCode, price] of Object.entries(p.prices)) {
          const chId = chMap.get(chCode);
          if (chId) {
            await client.query(
              `INSERT INTO product_prices (product_id, sales_channel_id, price)
               VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
              [productId, chId, price]
            );
          }
        }

        const { rows: recRows } = await client.query(
          `INSERT INTO product_recipes (product_id, version, yield_quantity, yield_unit, effective_from, is_active)
           VALUES ($1, 1, 1, $2, CURRENT_DATE, true)
           RETURNING id`,
          [productId, p.unit]
        );
        const recipeId = recRows[0].id;
        for (const [ingCode, qty, unit] of p.recipe) {
          await client.query(
            `INSERT INTO product_recipe_details (recipe_id, ingredient_id, quantity, unit)
             VALUES ($1, $2, $3, $4)`,
            [recipeId, ingMap.get(ingCode), qty, unit]
          );
        }

        for (const outlet of outletRows) {
          await client.query(
            `INSERT INTO outlet_products (outlet_id, product_id, is_available)
             VALUES ($1, $2, true) ON CONFLICT DO NOTHING`,
            [outlet.id, productId]
          );
        }
      }
    }

    await client.query('COMMIT');
    logger.info('kiyaku_db seed completed');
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
      logger.error({ err }, 'kiyaku_db seed failed');
      await pool.end();
      process.exit(1);
    });
}
