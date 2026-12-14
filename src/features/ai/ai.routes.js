import express from 'express';
import { createAuthenticateMiddleware, requireRole } from '../../shared/auth.middleware.js';
import { validateBody } from '../../shared/validate.js';
import { createAiControllers } from './ai.controller.js';
import { AskAiSchema } from './ai.schema.js';

export function createAiRouter({ jwtSecret, reportsRepo, fetchImpl, apiKey, model } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });
  const controllers = createAiControllers({ reportsRepo, fetchImpl, apiKey, model });

  router.use(authenticate, requireRole('ADMIN_PUSAT'));
  router.post('/ask', validateBody(AskAiSchema), controllers.ask);

  return router;
}
