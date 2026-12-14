import { query } from '../../shared/db.js';

export const reportsRepository = {
  async getSummary({ date } = {}) {
    const targetDate = date || new Date().toISOString().slice(0, 10);

    const { rows: summaryRows } = await query(
      `SELECT
         COALESCE(SUM(t.net_amount) FILTER (WHERE tt.code = 'SALE' AND t.status = 'COMPLETED'), 0)::float8 AS "totalIncome",
         COALESCE(SUM(t.net_amount) FILTER (WHERE tt.code = 'EXPENSE' AND t.status = 'COMPLETED'), 0)::float8 AS "totalExpense",
         COUNT(*) FILTER (WHERE tt.code = 'SALE' AND t.status = 'COMPLETED')::int AS "totalOrders"
       FROM transactions t
       JOIN transaction_types tt ON tt.id = t.transaction_type_id
       WHERE t.transaction_date = $1::date`,
      [targetDate]
    );

    const { rows: hppRows } = await query(
      `SELECT COALESCE(SUM(td.hpp_snapshot * td.quantity), 0)::float8 AS "totalHpp"
       FROM transaction_details td
       JOIN transactions t ON t.id = td.transaction_id
       JOIN transaction_types tt ON tt.id = t.transaction_type_id
       WHERE t.transaction_date = $1::date AND tt.code = 'SALE' AND t.status = 'COMPLETED'`,
      [targetDate]
    );

    const { rows: outletRows } = await query(
      `SELECT o.id AS "outletId", o.name AS "outletName",
              COALESCE(SUM(t.net_amount) FILTER (WHERE tt.code = 'SALE' AND t.status = 'COMPLETED'), 0)::float8 AS income,
              COALESCE(SUM(t.net_amount) FILTER (WHERE tt.code = 'EXPENSE' AND t.status = 'COMPLETED'), 0)::float8 AS expense
       FROM outlets o
       LEFT JOIN transactions t ON t.outlet_id = o.id AND t.transaction_date = $1::date
       LEFT JOIN transaction_types tt ON tt.id = t.transaction_type_id
       GROUP BY o.id, o.name
       ORDER BY o.id ASC`,
      [targetDate]
    );

    const { rows: balanceRows } = await query(
      `SELECT account_code AS code, account_name AS name, current_balance::float8 AS balance
       FROM v_account_balances
       ORDER BY account_id ASC`
    );

    const s = summaryRows[0];
    const totalHpp = hppRows[0]?.totalHpp ?? 0;
    return {
      date: targetDate,
      totalIncome: s.totalIncome,
      totalExpense: s.totalExpense,
      totalHpp,
      grossProfit: s.totalIncome - totalHpp,
      netProfit: s.totalIncome - s.totalExpense,
      totalOrders: s.totalOrders,
      byOutlet: outletRows,
      accountBalances: balanceRows,
    };
  },

  async getProductsHpp() {
    const { rows } = await query(
      `SELECT p.id, p.sku, p.name, c.name AS "categoryName", p.hpp_method AS "hppMethod",
              COALESCE(pp.price, 0)::float8 AS "sellingPrice",
              fn_get_product_base_hpp(p.id)::float8 AS "hppCost"
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN product_prices pp ON pp.product_id = p.id
         AND pp.sales_channel_id = (SELECT id FROM sales_channels WHERE code = 'OFFLINE' LIMIT 1)
       WHERE p.is_active = true
       ORDER BY p.id ASC`
    );
    return rows;
  },
};
