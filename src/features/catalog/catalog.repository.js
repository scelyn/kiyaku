import { pool, query } from '../../shared/db.js';
import { NotFoundError } from '../../shared/errors.js';

export const catalogRepository = {
  async listProducts({ includeHpp = false, activeOnly = false } = {}) {
    const whereSql = activeOnly ? 'WHERE p.is_active = true' : '';
    const { rows: products } = await query(
      `SELECT p.id, p.category_id AS "categoryId", c.name AS "categoryName", p.sku, p.name, p.unit,
              p.hpp_method AS "hppMethod", p.is_active AS "isActive", p.image_url AS "imageUrl",
              fn_get_product_base_hpp(p.id)::float8 AS "baseHpp"
       FROM products p
       JOIN categories c ON c.id = p.category_id
       ${whereSql}
       ORDER BY p.id ASC`
    );

    const { rows: prices } = await query(
      `SELECT pp.product_id AS "productId", sc.id AS "salesChannelId", sc.code AS "channelCode",
              sc.name AS "channelName", sc.is_online AS "isOnline", pp.price::float8 AS price
       FROM product_prices pp
       JOIN sales_channels sc ON sc.id = pp.sales_channel_id
       WHERE sc.is_active = true`
    );

    const { rows: customComponents } = await query(
      `SELECT id, product_id AS "productId", ingredient_id AS "ingredientId",
              component_name AS "componentName", unit, unit_cost::float8 AS "unitCost",
              sort_order AS "sortOrder"
       FROM product_custom_components
       WHERE is_active = true
       ORDER BY sort_order ASC, id ASC`
    );

    return products.map((p) => {
      const productPrices = prices.filter((pr) => pr.productId === p.id);
      const components = customComponents
        .filter((cc) => cc.productId === p.id)
        .map((cc) => (includeHpp ? cc : { id: cc.id, componentName: cc.componentName, unit: cc.unit }));
      const baseItem = {
        id: p.id,
        categoryId: p.categoryId,
        categoryName: p.categoryName,
        sku: p.sku,
        name: p.name,
        unit: p.unit,
        hppMethod: p.hppMethod,
        isActive: p.isActive,
        imageUrl: p.imageUrl ?? null,
        prices: productPrices,
        customComponents: components,
      };
      return includeHpp ? { ...baseItem, baseHpp: p.baseHpp } : baseItem;
    });
  },

  async listIngredients() {
    const { rows } = await query(
      `SELECT id, code, name, unit, latest_unit_cost::float8 AS "latestUnitCost", is_active AS "isActive"
       FROM ingredients
       WHERE is_active = true
       ORDER BY id ASC`
    );
    return rows;
  },

  async listReferenceData() {
    const [categories, salesChannels, expenseCategories, paymentMethods] = await Promise.all([
      query(`SELECT id, name FROM categories ORDER BY id ASC`),
      query(`SELECT id, code, name, is_online AS "isOnline" FROM sales_channels WHERE is_active = true ORDER BY id ASC`),
      query(`SELECT id, name, description FROM expense_categories WHERE is_active = true ORDER BY id ASC`),
      query(`SELECT id, code, name FROM payment_methods WHERE is_active = true ORDER BY id ASC`),
    ]);
    return {
      categories: categories.rows,
      salesChannels: salesChannels.rows,
      expenseCategories: expenseCategories.rows,
      paymentMethods: paymentMethods.rows,
    };
  },

  async createIngredient(payload) {
    const { rows } = await query(
      `INSERT INTO ingredients (code, name, unit, latest_unit_cost)
       VALUES ($1, $2, $3, $4)
       RETURNING id, code, name, unit, latest_unit_cost::float8 AS "latestUnitCost", is_active AS "isActive"`,
      [payload.code.toUpperCase(), payload.name, payload.unit, payload.latestUnitCost]
    );
    return rows[0];
  },

  async createProduct(payload) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      let resolvedCategoryId = payload.categoryId;
      if (!resolvedCategoryId) {
        const catName = payload.categoryName?.trim() || 'Makanan';
        await client.query(`INSERT INTO categories (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`, [
          catName,
        ]);
        const { rows: catRows } = await client.query(`SELECT id FROM categories WHERE name = $1`, [
          catName,
        ]);
        resolvedCategoryId = catRows[0].id;
      }

      const sku = payload.sku ? payload.sku.toUpperCase() : `KYK-${Date.now().toString().slice(-6)}`;

      const { rows: pRows } = await client.query(
        `INSERT INTO products (category_id, sku, name, unit, hpp_method, image_url)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, sku, name, unit, hpp_method AS "hppMethod", image_url AS "imageUrl"`,
        [resolvedCategoryId, sku, payload.name, payload.unit, payload.hppMethod, payload.imageUrl ?? null]
      );
      const product = pRows[0];

      const { rows: chRows } = await client.query(`SELECT id, code FROM sales_channels`);
      const chMap = new Map(chRows.map((c) => [c.code, c.id]));
      for (const pr of payload.prices) {
        const chId = chMap.get(pr.salesChannelCode);
        if (chId) {
          await client.query(
            `INSERT INTO product_prices (product_id, sales_channel_id, price) VALUES ($1, $2, $3)`,
            [product.id, chId, pr.price]
          );
        }
      }

      if (payload.recipe && payload.recipe.details.length > 0) {
        const { rows: rRows } = await client.query(
          `INSERT INTO product_recipes (product_id, version, yield_quantity, yield_unit, effective_from, is_active)
           VALUES ($1, 1, $2, $3, CURRENT_DATE, true)
           RETURNING id`,
          [product.id, payload.recipe.yieldQuantity, payload.unit]
        );
        const recipeId = rRows[0].id;
        for (const d of payload.recipe.details) {
          let ingId = d.ingredientId;
          if (!ingId && d.ingredientName) {
            const { rows: foundIng } = await client.query(
              `SELECT id FROM ingredients WHERE LOWER(name) = LOWER($1) LIMIT 1`,
              [d.ingredientName.trim()]
            );
            if (foundIng[0]) {
              ingId = foundIng[0].id;
            } else {
              const code = `ING-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`;
              const { rows: newIng } = await client.query(
                `INSERT INTO ingredients (code, name, unit, latest_unit_cost)
                 VALUES ($1, $2, $3, $4)
                 RETURNING id`,
                [code, d.ingredientName.trim(), d.unit, d.unitCost ?? 0]
              );
              ingId = newIng[0].id;
            }
          }
          if (ingId) {
            await client.query(
              `INSERT INTO product_recipe_details (recipe_id, ingredient_id, quantity, unit)
               VALUES ($1, $2, $3, $4)`,
              [recipeId, ingId, d.quantity, d.unit]
            );
          }
        }
      }

      const { rows: outletRows } = await client.query(`SELECT id FROM outlets WHERE is_active = true`);
      for (const o of outletRows) {
        await client.query(
          `INSERT INTO outlet_products (outlet_id, product_id, is_available) VALUES ($1, $2, true) ON CONFLICT DO NOTHING`,
          [o.id, product.id]
        );
      }

      await client.query('COMMIT');
      return product;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async updateProduct(id, payload) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: prodRows } = await client.query(
        `UPDATE products
         SET name = COALESCE($2, name),
             is_active = COALESCE($3, is_active),
             image_url = COALESCE($4, image_url)
         WHERE id = $1
         RETURNING id, name, sku, unit, hpp_method AS "hppMethod", is_active AS "isActive", image_url AS "imageUrl"`,
        [id, payload.name ?? null, payload.isActive ?? null, payload.imageUrl ?? null]
      );
      const updated = prodRows[0];
      if (!updated) throw new NotFoundError('Product not found');

      if (payload.sellingPriceOffline !== undefined || payload.sellingPriceOnline !== undefined) {
        const { rows: chRows } = await client.query(`SELECT id, code FROM sales_channels`);
        const chMap = new Map(chRows.map((c) => [c.code, c.id]));

        const priceUpdates = [];
        if (payload.sellingPriceOffline !== undefined) {
          priceUpdates.push(['OFFLINE', payload.sellingPriceOffline], ['WHATSAPP', payload.sellingPriceOffline]);
        }
        if (payload.sellingPriceOnline !== undefined) {
          priceUpdates.push(['GOFOOD', payload.sellingPriceOnline], ['GRABFOOD', payload.sellingPriceOnline]);
        }

        for (const [code, price] of priceUpdates) {
          const chId = chMap.get(code);
          if (chId) {
            await client.query(
              `INSERT INTO product_prices (product_id, sales_channel_id, price)
               VALUES ($1, $2, $3)
               ON CONFLICT (product_id, sales_channel_id)
               DO UPDATE SET price = EXCLUDED.price`,
              [id, chId, price]
            );
          }
        }
      }

      await client.query('COMMIT');
      return updated;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },
};
