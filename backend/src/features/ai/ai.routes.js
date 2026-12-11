import express from 'express';
import { createAuthenticateMiddleware, requireRole } from '../../shared/auth.middleware.js';
import { validateBody } from '../../shared/validate.js';
import { createAiControllers } from './ai.controller.js';
import { AskAiSchema } from './ai.schema.js';
import { createAiRateLimit } from './ai-rate-limit.js';

export function createAiRouter({ jwtSecret, ...aiDeps } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });
  const controllers = createAiControllers(aiDeps);

  router.use(authenticate, requireRole('owner'));
  router.post('/ask', validateBody(AskAiSchema), createAiRateLimit(), controllers.ask);

  return router;
}
