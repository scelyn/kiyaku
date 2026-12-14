import express from 'express';
import { createAuthenticateMiddleware, requireRole } from '../../shared/auth.middleware.js';
import { NotFoundError } from '../../shared/errors.js';
import { validateBody } from '../../shared/validate.js';
import { outletsRepository } from './outlets.repository.js';
import { CreateOutletSchema, UpdateOutletSchema } from './outlets.schema.js';

export function createOutletsRouter({ repo = outletsRepository, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });

  router.use(authenticate);

  router.get('/', requireRole('ADMIN_PUSAT', 'KASIR'), async (_req, res, next) => {
    try {
      const outlets = await repo.list();
      res.status(200).json({ success: true, data: outlets });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireRole('ADMIN_PUSAT'), validateBody(CreateOutletSchema), async (req, res, next) => {
    try {
      const outlet = await repo.create(req.body);
      res.status(201).json({ success: true, data: outlet });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', requireRole('ADMIN_PUSAT'), validateBody(UpdateOutletSchema), async (req, res, next) => {
    try {
      const updated = await repo.update(req.params.id, req.body);
      if (!updated) throw new NotFoundError('Outlet not found');
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
