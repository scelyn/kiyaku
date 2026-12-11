import { findOpenCashSession, pool, query } from '../../shared/db.js';

export const notesRepository = {
  async getActiveProducts() {
    const { rows } = await query(
      `SELECT id, name, category, selling_price AS "sellingPrice", hpp_cost AS "hppCost"
       FROM products
       WHERE is_active = TRUE
       ORDER BY category, name`
    );
    return rows;
  },

  async getProductsByIds(ids) {
    if (ids.length === 0) return [];
    const { rows } = await query(
      `SELECT id, name, category, selling_price AS "sellingPrice", hpp_cost AS "hppCost"
       FROM products
       WHERE id = ANY($1::uuid[]) AND is_active = TRUE`,
      [ids]
    );
    return rows;
  },

  getOpenCashSession: findOpenCashSession,

  async listNotes({ status, sessionId } = {}) {
    const conditions = [];
    const params = [];

    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (sessionId) {
      params.push(sessionId);
      conditions.push(`cash_session_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT id, cash_session_id AS "cashSessionId", created_by AS "createdBy",
              customer_name AS "customerName", source, status,
              payment_method AS "paymentMethod", total_amount AS "totalAmount",
              created_at AS "createdAt", paid_at AS "paidAt"
       FROM order_notes
       ${whereClause}
       ORDER BY created_at DESC`,
      params
    );
    return rows;
  },

  async getNoteById(id) {
    const { rows: noteRows } = await query(
      `SELECT id, cash_session_id AS "cashSessionId", created_by AS "createdBy",
              customer_name AS "customerName", source, status,
              payment_method AS "paymentMethod", total_amount AS "totalAmount",
              created_at AS "createdAt", paid_at AS "paidAt"
       FROM order_notes
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    const note = noteRows[0];
    if (!note) return null;

    const { rows: items } = await query(
      `SELECT i.id, i.product_id AS "productId", p.name AS "productName",
              i.spice_level AS "spiceLevel", i.toppings_json AS "toppings",
              i.quantity, i.subtotal
       FROM order_note_items i
       JOIN products p ON p.id = i.product_id
       WHERE i.order_note_id = $1`,
      [id]
    );

    return { ...note, items };
  },

  async createNoteWithItems({ cashSessionId, createdBy, customerName, source, totalAmount, items }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: noteRows } = await client.query(
        `INSERT INTO order_notes (cash_session_id, created_by, customer_name, source, status, total_amount)
         VALUES ($1, $2, $3, $4, 'unpaid', $5)
         RETURNING id, cash_session_id AS "cashSessionId", created_by AS "createdBy",
                   customer_name AS "customerName", source, status,
                   payment_method AS "paymentMethod", total_amount AS "totalAmount",
                   created_at AS "createdAt", paid_at AS "paidAt"`,
        [cashSessionId, createdBy, customerName ?? null, source, totalAmount]
      );
      const note = noteRows[0];

      const insertedItems = [];
      for (const item of items) {
        const { rows: itemRows } = await client.query(
          `INSERT INTO order_note_items (order_note_id, product_id, spice_level, toppings_json, quantity, subtotal)
           VALUES ($1, $2, $3, $4::jsonb, $5, $6)
           RETURNING id, product_id AS "productId", spice_level AS "spiceLevel",
                     toppings_json AS "toppings", quantity, subtotal`,
          [
            note.id,
            item.productId,
            item.spiceLevel ?? null,
            JSON.stringify(item.toppings),
            item.quantity,
            item.subtotal,
          ]
        );
        insertedItems.push({ ...itemRows[0], productName: item.productName });
      }

      await client.query('COMMIT');
      return { ...note, items: insertedItems };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async addItemsToNote(noteId, { addedAmount, items }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      for (const item of items) {
        await client.query(
          `INSERT INTO order_note_items (order_note_id, product_id, spice_level, toppings_json, quantity, subtotal)
           VALUES ($1, $2, $3, $4::jsonb, $5, $6)`,
          [
            noteId,
            item.productId,
            item.spiceLevel ?? null,
            JSON.stringify(item.toppings),
            item.quantity,
            item.subtotal,
          ]
        );
      }

      await client.query(
        `UPDATE order_notes
         SET total_amount = total_amount + $2
         WHERE id = $1`,
        [noteId, addedAmount]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    return this.getNoteById(noteId);
  },

  async settleNoteAndRecordIncome({ noteId, cashSessionId, paymentMethod, amount, description }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: noteRows } = await client.query(
        `UPDATE order_notes
         SET status = 'paid', payment_method = $2, paid_at = NOW()
         WHERE id = $1 AND status = 'unpaid'
         RETURNING id, cash_session_id AS "cashSessionId", created_by AS "createdBy",
                   customer_name AS "customerName", source, status,
                   payment_method AS "paymentMethod", total_amount AS "totalAmount",
                   created_at AS "createdAt", paid_at AS "paidAt"`,
        [noteId, paymentMethod]
      );

      if (noteRows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const { rows: txRows } = await client.query(
        `INSERT INTO transactions (cash_session_id, order_note_id, type, payment_method, amount, description)
         VALUES ($1, $2, 'income', $3, $4, $5)
         RETURNING id, cash_session_id AS "cashSessionId", order_note_id AS "orderNoteId",
                   type, payment_method AS "paymentMethod", amount, description, created_at AS "createdAt"`,
        [cashSessionId, noteId, paymentMethod, amount, description]
      );

      await client.query('COMMIT');
      return { note: noteRows[0], transaction: txRows[0] };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },
};
