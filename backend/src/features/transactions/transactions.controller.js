import { recordExpense, removeTransaction } from './transactions.service.js';

export function createTransactionsControllers(repo) {
  return {
    async createExpense(req, res, next) {
      try {
        const expense = await recordExpense(req.body, repo);
        res.status(201).json({ success: true, data: expense });
      } catch (err) {
        next(err);
      }
    },

    async remove(req, res, next) {
      try {
        const result = await removeTransaction(req.params.id, repo);
        res.status(200).json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },
  };
}
