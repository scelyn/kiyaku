import { findOpenCashSession, query } from '../../shared/db.js';

export const cashSessionsRepository = {
  getOpenCashSession: findOpenCashSession,

  async getLastClosedCashSession() {
    const { rows } = await query(
      `SELECT id, actual_cash AS "actualCash", actual_qris AS "actualQris", closed_at AS "closedAt"
       FROM cash_sessions
       WHERE status = 'closed'
       ORDER BY closed_at DESC
       LIMIT 1`
    );
    return rows[0] ?? null;
  },

  async createOpenSession({ openedBy, openingCash }) {
    const { rows } = await query(
      `INSERT INTO cash_sessions (opened_by, opening_cash, status)
       VALUES ($1, $2, 'open')
       RETURNING id, opened_by AS "openedBy", opening_cash AS "openingCash",
                 status, opened_at AS "openedAt"`,
      [openedBy, openingCash]
    );
    return rows[0];
  },

  async getSessionSummaryData(sessionId) {
    const { rows: txTotals } = await query(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'income' AND payment_method = 'cash' THEN amount ELSE 0 END), 0)::int AS "cashIncome",
         COALESCE(SUM(CASE WHEN type = 'expense' AND payment_method = 'cash' THEN amount ELSE 0 END), 0)::int AS "cashExpense",
         COALESCE(SUM(CASE WHEN type = 'income' AND payment_method = 'qris' THEN amount ELSE 0 END), 0)::int AS "qrisIncome",
         COALESCE(SUM(CASE WHEN type = 'expense' AND payment_method = 'qris' THEN amount ELSE 0 END), 0)::int AS "qrisExpense"
       FROM transactions
       WHERE cash_session_id = $1`,
      [sessionId]
    );

    const { rows: unpaidNotes } = await query(
      `SELECT id, customer_name AS "customerName", total_amount AS "totalAmount", created_at AS "createdAt"
       FROM order_notes
       WHERE cash_session_id = $1 AND status = 'unpaid'
       ORDER BY created_at ASC`,
      [sessionId]
    );

    return {
      ...txTotals[0],
      unpaidNotes,
    };
  },

  async closeSession(sessionId, { actualCash, actualQris, cashDiscrepancy, qrisDiscrepancy }) {
    const { rows } = await query(
      `UPDATE cash_sessions
       SET actual_cash = $2,
           actual_qris = $3,
           cash_discrepancy = $4,
           qris_discrepancy = $5,
           status = 'closed',
           closed_at = NOW()
       WHERE id = $1
       RETURNING id, opened_by AS "openedBy", opening_cash AS "openingCash",
                 actual_cash AS "actualCash", actual_qris AS "actualQris",
                 cash_discrepancy AS "cashDiscrepancy", qris_discrepancy AS "qrisDiscrepancy",
                 status, opened_at AS "openedAt", closed_at AS "closedAt"`,
      [sessionId, actualCash, actualQris, cashDiscrepancy, qrisDiscrepancy]
    );
    return rows[0];
  },
};
