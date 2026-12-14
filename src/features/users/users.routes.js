import express from 'express';
import { createAuthenticateMiddleware, requireRole } from '../../shared/auth.middleware.js';
import { validateBody } from '../../shared/validate.js';
import { usersRepository } from './users.repository.js';
import { CreateUserSchema, UpdateUserSchema } from './users.schema.js';

export function createUsersRouter({ repo = usersRepository, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });

  router.use(authenticate, requireRole('ADMIN_PUSAT'));

  router.get('/', async (_req, res, next) => {
    try {
      const users = await repo.list();
      res.status(200).json({ success: true, data: users });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', validateBody(CreateUserSchema), async (req, res, next) => {
    try {
      const user = await repo.create(req.body);
      res.status(201).json({ success: true, data: user });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', validateBody(UpdateUserSchema), async (req, res, next) => {
    try {
      const user = await repo.update(req.params.id, req.body);
      res.status(200).json({ success: true, data: user });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
