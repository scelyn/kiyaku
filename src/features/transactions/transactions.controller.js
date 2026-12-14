import {
  cancelTransaction,
  completeSale,
  createSale,
  listTransactions,
  recordExpense,
} from './transactions.service.js';

export function createTransactionsControllers(repo) {
  return {
    async list(req, res, next) {
      try {
        const { outletId, status, limit } = req.query;
        const rows = await listTransactions(
          {
            outletId: outletId ? Number(outletId) : undefined,
            status: status || undefined,
            limit: limit ? Number(limit) : 50,
          },
          repo
        );
        res.status(200).json({ success: true, data: rows });
      } catch (err) {
        next(err);
      }
    },

    async createSale(req, res, next) {
      try {
        const result = await createSale(req.body, req.user, repo);
        res.status(201).json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async completeSale(req, res, next) {
      try {
        const result = await completeSale(req.params.id, req.body, req.user, repo);
        res.status(200).json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async cancel(req, res, next) {
      try {
        const result = await cancelTransaction(req.params.id, req.user, repo);
        res.status(200).json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async createExpense(req, res, next) {
      try {
        const result = await recordExpense(req.body, req.user, repo);
        res.status(201).json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },
  };
}
