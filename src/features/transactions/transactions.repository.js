import { pool, query } from '../../shared/db.js';
import { ConflictError, NotFoundError, ValidationError } from '../../shared/errors.js';

export const transactionsRepository = {
  async listTransactions({ limit = 50, outletId, status } = {}) {
    const params = [];
    const where = [];
    if (outletId) {
      params.push(outletId);
      where.push(`t.outlet_id = $${params.length}`);
    }
    if (status) {
      params.push(status);
      where.push(`t.status = $${params.length}`);
    }
    params.push(limit);

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT t.id, t.transaction_number AS "transactionNumber", tt.code AS "typeCode", tt.name AS "typeName",
              t.outlet_id AS "outletId", o.name AS "outletName",
              sc.code AS "channelCode", sc.name AS "channelName",
              ec.name AS "expenseCategoryName",
              t.status, t.gross_amount::float8 AS "grossAmount", t.platform_fee::float8 AS "platformFee",
              t.net_amount::float8 AS "netAmount", t.transaction_date AS "transactionDate",
              t.notes, t.created_at AS "createdAt"
       FROM transactions t
       JOIN transaction_types tt ON tt.id = t.transaction_type_id
       LEFT JOIN outlets o ON o.id = t.outlet_id
       LEFT JOIN sales_channels sc ON sc.id = t.sales_channel_id
       LEFT JOIN expense_categories ec ON ec.id = t.expense_category_id
       ${whereSql}
       ORDER BY t.created_at DESC
       LIMIT $${params.length}`,
      params
    );
    return rows;
  },

  async createSale(payload, userId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const [typeRes, channelRes, accountRes, methodRes] = await Promise.all([
        client.query(`SELECT id FROM transaction_types WHERE code = 'SALE'`),
        client.query(`SELECT id FROM sales_channels WHERE code = $1`, [payload.salesChannelCode]),
        client.query(`SELECT id FROM accounts WHERE code = $1`, [payload.accountCode]),
        client.query(`SELECT id FROM payment_methods WHERE code = $1`, [payload.paymentMethodCode]),
      ]);

      const txTypeId = typeRes.rows[0]?.id;
      const channelId = channelRes.rows[0]?.id;
      const accountId = accountRes.rows[0]?.id;
      const methodId = methodRes.rows[0]?.id;
      if (!txTypeId || !channelId || !accountId || !methodId) {
        throw new ValidationError('Invalid sales channel, account, or payment method code');
      }

      const productIds = [...new Set(payload.items.map((i) => i.productId))];
      const { rows: priceRows } = await client.query(
        `SELECT p.id, p.name, p.hpp_method AS "hppMethod", pp.price::float8 AS price
         FROM products p
         JOIN product_prices pp ON pp.product_id = p.id AND pp.sales_channel_id = $2
         WHERE p.id = ANY($1::bigint[]) AND p.is_active = true`,
        [productIds, channelId]
      );
      const priceMap = new Map(priceRows.map((r) => [Number(r.id), r]));

      let grossAmount = 0;
      const resolvedItems = payload.items.map((item) => {
        const prod = priceMap.get(Number(item.productId));
        if (!prod) {
          throw new ValidationError(`Product ${item.productId} not found or has no price for ${payload.salesChannelCode}`);
        }
        const subtotal = Number((prod.price * item.quantity).toFixed(2));
        grossAmount += subtotal;
        return {
          productId: Number(item.productId),
          quantity: item.quantity,
          unitPrice: prod.price,
          subtotal,
          customComponents: item.customComponents || [],
        };
      });

      const netAmount = Math.max(0, Number((grossAmount - payload.platformFee).toFixed(2)));
      const txNumber = `TRX-${Date.now()}`;

      const { rows: txRows } = await client.query(
        `INSERT INTO transactions (
           transaction_number, transaction_type_id, outlet_id, sales_channel_id,
           destination_account_id, funding_source, status, gross_amount, platform_fee, net_amount,
           transaction_date, notes, created_by
         )
         VALUES ($1, $2, $3, $4, $5, 'EXTERNAL', 'DRAFT', $6, $7, $8, CURRENT_DATE, $9, $10)
         RETURNING id, transaction_number AS "transactionNumber"`,
        [
          txNumber,
          txTypeId,
          payload.outletId,
          channelId,
          accountId,
          grossAmount,
          payload.platformFee,
          netAmount,
          payload.notes ?? null,
          userId,
        ]
      );
      const tx = txRows[0];

      for (const item of resolvedItems) {
        const { rows: detRows } = await client.query(
          `INSERT INTO transaction_details (transaction_id, product_id, quantity, unit_price, subtotal)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [tx.id, item.productId, item.quantity, item.unitPrice, item.subtotal]
        );
        const detailId = detRows[0].id;
        for (const comp of item.customComponents) {
          await client.query(
            `INSERT INTO transaction_custom_details (
               transaction_detail_id, product_custom_component_id, component_name_snapshot,
               quantity, unit_snapshot, unit_cost_snapshot, subtotal_hpp
             ) VALUES ($1, $2, '', $3, '', 0, 0)`,
            [detailId, comp.componentId, comp.quantity]
          );
        }
      }

      if (payload.status === 'COMPLETED') {
        await client.query(
          `INSERT INTO payments (transaction_id, payment_method_id, account_id, amount, paid_at)
           VALUES ($1, $2, $3, $4, NOW())`,
          [tx.id, methodId, accountId, netAmount]
        );
        await client.query(
          `INSERT INTO account_transactions (transaction_id, account_id, movement_type, amount, created_by)
           VALUES ($1, $2, 'IN', $3, $4)`,
          [tx.id, accountId, netAmount, userId]
        );
        await client.query(
          `UPDATE transactions SET status = 'COMPLETED', updated_by = $2 WHERE id = $1`,
          [tx.id, userId]
        );
      }

      await client.query('COMMIT');
      return {
        id: tx.id,
        transactionNumber: tx.transactionNumber,
        status: payload.status,
        grossAmount,
        platformFee: payload.platformFee,
        netAmount,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async completeSale(id, payload, userId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: txRows } = await client.query(
        `SELECT id, status, net_amount::float8 AS "netAmount" FROM transactions WHERE id = $1 FOR UPDATE`,
        [id]
      );
      const tx = txRows[0];
      if (!tx) throw new NotFoundError('Transaction not found');
      if (tx.status !== 'DRAFT') throw new ConflictError('Only DRAFT transactions can be completed');

      const [accountRes, methodRes] = await Promise.all([
        client.query(`SELECT id FROM accounts WHERE code = $1`, [payload.accountCode]),
        client.query(`SELECT id FROM payment_methods WHERE code = $1`, [payload.paymentMethodCode]),
      ]);
      const accountId = accountRes.rows[0]?.id;
      const methodId = methodRes.rows[0]?.id;
      if (!accountId || !methodId) throw new ValidationError('Invalid account or payment method code');

      await client.query(
        `INSERT INTO payments (transaction_id, payment_method_id, account_id, amount, paid_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [tx.id, methodId, accountId, tx.netAmount]
      );
      await client.query(
        `INSERT INTO account_transactions (transaction_id, account_id, movement_type, amount, created_by)
         VALUES ($1, $2, 'IN', $3, $4)`,
        [tx.id, accountId, tx.netAmount, userId]
      );
      await client.query(
        `UPDATE transactions SET status = 'COMPLETED', destination_account_id = $2, updated_by = $3 WHERE id = $1`,
        [tx.id, accountId, userId]
      );

      await client.query('COMMIT');
      return { id: tx.id, status: 'COMPLETED', netAmount: tx.netAmount };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async cancelDraft(id, userId) {
    const { rows } = await query(
      `UPDATE transactions SET status = 'CANCELLED', updated_by = $2
       WHERE id = $1 AND status = 'DRAFT'
       RETURNING id, status`,
      [id, userId]
    );
    if (!rows[0]) {
      throw new ConflictError('Transaction not found or already finalized');
    }
    return rows[0];
  },

  async createExpense(payload, userId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const [typeRes, accountRes] = await Promise.all([
        client.query(`SELECT id FROM transaction_types WHERE code = 'EXPENSE'`),
        client.query(`SELECT id FROM accounts WHERE code = $1`, [payload.accountCode]),
      ]);
      const txTypeId = typeRes.rows[0]?.id;
      const accountId = accountRes.rows[0]?.id;
      if (!txTypeId || !accountId) throw new ValidationError('Invalid expense type or account code');

      const txNumber = `EXP-${Date.now()}`;
      const { rows: txRows } = await client.query(
        `INSERT INTO transactions (
           transaction_number, transaction_type_id, outlet_id, expense_category_id,
           source_account_id, funding_source, status, gross_amount, platform_fee, net_amount,
           transaction_date, notes, created_by
         )
         VALUES ($1, $2, $3, $4, $5, 'INTERNAL', 'DRAFT', $6, 0, $6, CURRENT_DATE, $7, $8)
         RETURNING id, transaction_number AS "transactionNumber"`,
        [
          txNumber,
          txTypeId,
          payload.outletId ?? null,
          payload.expenseCategoryId,
          accountId,
          payload.amount,
          payload.description,
          userId,
        ]
      );
      const tx = txRows[0];

      await client.query(
        `INSERT INTO account_transactions (transaction_id, account_id, movement_type, amount, created_by)
         VALUES ($1, $2, 'OUT', $3, $4)`,
        [tx.id, accountId, payload.amount, userId]
      );
      await client.query(
        `UPDATE transactions SET status = 'COMPLETED', updated_by = $2 WHERE id = $1`,
        [tx.id, userId]
      );

      await client.query('COMMIT');
      return {
        id: tx.id,
        transactionNumber: tx.transactionNumber,
        status: 'COMPLETED',
        amount: payload.amount,
        description: payload.description,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },
};
