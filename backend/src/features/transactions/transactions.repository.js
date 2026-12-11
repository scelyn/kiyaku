import { findOpenCashSession, query } from '../../shared/db.js';

export const transactionsRepository = {
  getOpenCashSession: findOpenCashSession,

  async createExpense({ cashSessionId, paymentMethod, amount, description }) {
    const { rows } = await query(
      `INSERT INTO transactions (cash_session_id, type, payment_method, amount, description)
       VALUES ($1, 'expense', $2, $3, $4)
       RETURNING id, cash_session_id AS "cashSessionId", order_note_id AS "orderNoteId",
                 type, payment_method AS "paymentMethod", amount, description, created_at AS "createdAt"`,
      [cashSessionId, paymentMethod, amount, description]
    );
    return rows[0];
  },

  async deleteTransactionById(id) {
    const { rowCount } = await query('DELETE FROM transactions WHERE id = $1', [id]);
    return rowCount > 0;
  },
};
