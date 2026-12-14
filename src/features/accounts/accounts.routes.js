import express from 'express';
import { createAuthenticateMiddleware, requireRole } from '../../shared/auth.middleware.js';
import { validateBody } from '../../shared/validate.js';
import { accountsRepository } from './accounts.repository.js';
import { CreateAccountMutationSchema } from './accounts.schema.js';

export function createAccountsRouter({ repo = accountsRepository, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });

  router.use(authenticate, requireRole('ADMIN_PUSAT'));

  router.get('/', async (_req, res, next) => {
    try {
      const balances = await repo.listBalances();
      res.status(200).json({ success: true, data: balances });
    } catch (err) {
      next(err);
    }
  });

  router.get('/mutations', async (_req, res, next) => {
    try {
      const mutations = await repo.listMutations();
      res.status(200).json({ success: true, data: mutations });
    } catch (err) {
      next(err);
    }
  });

  router.post('/mutations', validateBody(CreateAccountMutationSchema), async (req, res, next) => {
    try {
      const result = await repo.createMutation(req.body, req.user.id);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
