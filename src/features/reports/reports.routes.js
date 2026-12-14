import express from 'express';
import { createAuthenticateMiddleware, requireRole } from '../../shared/auth.middleware.js';
import { createReportsControllers } from './reports.controller.js';

export function createReportsRouter({ repo, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });
  const controllers = createReportsControllers(repo);

  router.use(authenticate, requireRole('ADMIN_PUSAT'));
  router.get('/daily', controllers.daily);
  router.get('/hpp', controllers.hpp);

  return router;
}

export function createProductsRouter({ repo, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });
  const controllers = createReportsControllers(repo);

  router.use(authenticate, requireRole('ADMIN_PUSAT'));
  router.get('/hpp', controllers.hpp);

  return router;
}
