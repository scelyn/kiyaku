import express from 'express';
import { createAuthenticateMiddleware, requireRole } from '../../shared/auth.middleware.js';
import { validateBody } from '../../shared/validate.js';
import { createTransactionsControllers } from './transactions.controller.js';
import {
  CompleteSaleSchema,
  CreateExpenseSchema,
  CreateSaleSchema,
} from './transactions.schema.js';

export function createTransactionsRouter({ repo, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });
  const controllers = createTransactionsControllers(repo);

  router.use(authenticate);

  router.get('/', requireRole('ADMIN_PUSAT', 'KASIR'), controllers.list);
  router.post('/', requireRole('ADMIN_PUSAT', 'KASIR'), validateBody(CreateSaleSchema), controllers.createSale);
  router.post('/:id/complete', requireRole('ADMIN_PUSAT', 'KASIR'), validateBody(CompleteSaleSchema), controllers.completeSale);
  router.post('/:id/cancel', requireRole('ADMIN_PUSAT', 'KASIR'), controllers.cancel);

  return router;
}

export function createExpensesRouter({ repo, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });
  const controllers = createTransactionsControllers(repo);

  router.use(authenticate, requireRole('ADMIN_PUSAT', 'KASIR'));
  router.post('/', validateBody(CreateExpenseSchema), controllers.createExpense);

  return router;
}
