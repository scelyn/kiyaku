import express from 'express';
import { createAuthenticateMiddleware, requireRole } from '../../shared/auth.middleware.js';
import { validateBody } from '../../shared/validate.js';
import { createCashSessionsControllers } from './cash-sessions.controller.js';
import {
  CloseCashSessionSchema,
  OpenCashSessionSchema,
} from './cash-sessions.schema.js';

export function createCashSessionsRouter({ repo, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });
  const controllers = createCashSessionsControllers(repo);

  router.use(authenticate, requireRole('owner'));

  router.get('/current', controllers.current);
  router.post('/open', validateBody(OpenCashSessionSchema), controllers.open);
  router.post('/close', validateBody(CloseCashSessionSchema), controllers.close);

  return router;
}
