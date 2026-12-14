import { reportsRepository } from './reports.repository.js';

export async function getDailyReport({ date } = {}, repo = reportsRepository) {
  return repo.getSummary({ date });
}

export async function getProductHppReport(repo = reportsRepository) {
  const products = await repo.getProductsHpp();
  return products.map((p) => {
    const marginAmount = p.sellingPrice - p.hppCost;
    const marginPercent =
      p.sellingPrice > 0 ? Number(((marginAmount / p.sellingPrice) * 100).toFixed(2)) : 0;
    return { ...p, marginAmount, marginPercent };
  });
}
