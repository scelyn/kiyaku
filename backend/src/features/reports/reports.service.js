import { reportsRepository } from './reports.repository.js';

export async function getDailyReport({ date } = {}, repo = reportsRepository) {
  const summary = await repo.getDailySummary({ date });
  const netProfit = summary.totalIncome - summary.totalExpense;

  return {
    date: summary.date,
    totalIncome: summary.totalIncome,
    totalExpense: summary.totalExpense,
    netProfit,
    cashIncome: summary.cashIncome,
    qrisIncome: summary.qrisIncome,
    discrepancyHistory: summary.discrepancyHistory,
    ...(summary.transactionCount === undefined ? {} : {
      hasTransactions: summary.transactionCount > 0,
      dailyDiscrepancy: summary.dailyDiscrepancy,
    }),
  };
}

export async function getProductHppReport(repo = reportsRepository) {
  const products = await repo.getProductsHpp();

  return products.map((product) => {
    const marginAmount = product.sellingPrice - product.hppCost;
    const marginPercent =
      product.sellingPrice > 0
        ? Number(((marginAmount / product.sellingPrice) * 100).toFixed(2))
        : 0;

    return {
      ...product,
      marginAmount,
      marginPercent,
    };
  });
}
