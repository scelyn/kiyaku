import { getDailyReport, getProductHppReport } from './reports.service.js';

export function createReportsControllers(repo) {
  return {
    async daily(req, res, next) {
      try {
        const report = await getDailyReport({ date: req.query.date }, repo);
        res.status(200).json({ success: true, data: report });
      } catch (err) {
        next(err);
      }
    },

    async hpp(_req, res, next) {
      try {
        const products = await getProductHppReport(repo);
        res.status(200).json({ success: true, data: products });
      } catch (err) {
        next(err);
      }
    },
  };
}
