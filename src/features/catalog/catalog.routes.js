import express from 'express';
import { createAuthenticateMiddleware, requireRole } from '../../shared/auth.middleware.js';
import { validateBody } from '../../shared/validate.js';
import { catalogRepository } from './catalog.repository.js';
import { CreateIngredientSchema, CreateProductSchema, UpdateProductSchema } from './catalog.schema.js';

export function createCatalogRouter({ repo = catalogRepository, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });

  router.use(authenticate);

  router.get('/products', requireRole('ADMIN_PUSAT', 'KASIR'), async (req, res, next) => {
    try {
      const includeHpp = req.user.role === 'ADMIN_PUSAT';
      const products = await repo.listProducts({ includeHpp, activeOnly: !includeHpp });
      res.status(200).json({ success: true, data: products });
    } catch (err) {
      next(err);
    }
  });

  router.post('/products', requireRole('ADMIN_PUSAT'), validateBody(CreateProductSchema), async (req, res, next) => {
    try {
      const created = await repo.createProduct(req.body);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/products/:id', requireRole('ADMIN_PUSAT'), validateBody(UpdateProductSchema), async (req, res, next) => {
    try {
      const updated = await repo.updateProduct(req.params.id, req.body);
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  });

  router.get('/ingredients', requireRole('ADMIN_PUSAT'), async (_req, res, next) => {
    try {
      const ingredients = await repo.listIngredients();
      res.status(200).json({ success: true, data: ingredients });
    } catch (err) {
      next(err);
    }
  });

  router.post('/ingredients', requireRole('ADMIN_PUSAT'), validateBody(CreateIngredientSchema), async (req, res, next) => {
    try {
      const created = await repo.createIngredient(req.body);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  });

  router.get('/references', requireRole('ADMIN_PUSAT', 'KASIR'), async (_req, res, next) => {
    try {
      const refs = await repo.listReferenceData();
      res.status(200).json({ success: true, data: refs });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
