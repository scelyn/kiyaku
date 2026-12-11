import express from 'express';
import { createAuthenticateMiddleware, requireRole } from '../../shared/auth.middleware.js';
import { validateBody } from '../../shared/validate.js';
import { createTransactionsControllers } from './transactions.controller.js';
import { CreateExpenseSchema } from './transactions.schema.js';

export function createExpensesRouter({ repo, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });
  const controllers = createTransactionsControllers(repo);

  router.use(authenticate, requireRole('owner'));
  router.post('/', validateBody(CreateExpenseSchema), controllers.createExpense);

  return router;
}

export function createTransactionsRouter({ repo, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });
  const controllers = createTransactionsControllers(repo);

  router.use(authenticate, requireRole('owner'));
  router.delete('/:id', controllers.remove);

  return router;
}
