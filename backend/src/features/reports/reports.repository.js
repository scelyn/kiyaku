import { query } from '../../shared/db.js';

export const reportsRepository = {
  async getDailySummary({ date } = {}) {
    const targetDate = date || new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());

    const { rows: txRows } = await query(
      `SELECT
         COUNT(*)::int AS "transactionCount",
         COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0)::int AS "totalIncome",
         COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0)::int AS "totalExpense",
         COALESCE(SUM(CASE WHEN type = 'income' AND payment_method = 'cash' THEN amount ELSE 0 END), 0)::int AS "cashIncome",
         COALESCE(SUM(CASE WHEN type = 'income' AND payment_method = 'qris' THEN amount ELSE 0 END), 0)::int AS "qrisIncome"
       FROM transactions
       WHERE DATE(created_at AT TIME ZONE 'Asia/Jakarta') = $1::date`,
      [targetDate]
    );

    const { rows: discrepancyHistory } = await query(
      `SELECT id, opening_cash AS "openingCash", actual_cash AS "actualCash",
              actual_qris AS "actualQris", cash_discrepancy AS "cashDiscrepancy",
              qris_discrepancy AS "qrisDiscrepancy",
              (COALESCE(cash_discrepancy, 0) + COALESCE(qris_discrepancy, 0))::int AS "totalDiscrepancy",
              opened_at AS "openedAt", closed_at AS "closedAt"
       FROM cash_sessions
       WHERE status = 'closed'
       ORDER BY closed_at DESC
       LIMIT 30`
    );

    const { rows: dailyCash } = await query(
      `SELECT SUM(cash_discrepancy)::int AS "cashDiscrepancy",
              SUM(qris_discrepancy)::int AS "qrisDiscrepancy"
       FROM cash_sessions
       WHERE status = 'closed' AND DATE(closed_at AT TIME ZONE 'Asia/Jakarta') = $1::date`,
      [targetDate]
    );

    return {
      date: targetDate,
      dailyDiscrepancy: dailyCash[0],
      ...txRows[0],
      discrepancyHistory,
    };
  },

  async getProductsHpp() {
    const { rows } = await query(
      `SELECT id, name, category, selling_price AS "sellingPrice", hpp_cost AS "hppCost"
       FROM products
       WHERE is_active = TRUE
       ORDER BY category, name`
    );
    return rows;
  },
};
